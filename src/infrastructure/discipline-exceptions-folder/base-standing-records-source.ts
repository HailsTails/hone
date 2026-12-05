import type { ExceptionRepository } from "../../application/ports/records/exception-repository.ts";
import type { RecordsSourceOf } from "../../application/ports/records/records-source-of.ts";
import type { RecordsSource } from "../../application/ports/records/records-source.ts";
import { createClauseChecks } from "../../domain/language-layer/clause-checks.ts";
import { createRuleContent } from "../../domain/language-layer/rule-content.ts";
import type { SymptomCatalogue } from "../../domain/language-layer/symptom-catalogue.ts";
import { createBaseStandingRecords } from "../../domain/records/upgrade/base-standing-documents.ts";
import type { RecordInput } from "../../domain/records/upgrade/records-mapping.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { repoPathSchema } from "../hone-records-folder/repo-path.ts";
import { createCarriedDebtAtBase } from "./carried-debt-at-base.ts";
import { clauseAddressSchema } from "./clause-address.ts";
import {
  type BaseEntry,
  type VersionOneEntries,
  type VersionOneEntry,
  versionOneEntriesOf,
} from "./version-one-entries.ts";

type LocationInput = Extract<RecordInput, { readonly kind: "authorised-location" }>;

type LocationEntry =
  | { readonly location: "none" }
  | { readonly location: "input"; readonly input: LocationInput }
  | { readonly location: "unreadable"; readonly entry: VersionOneEntry };

const createLocationEntry = (request: { readonly base: BaseEntry }): LocationEntry => {
  const { entry, carried } = request.base;
  if (entry.kind !== "authorised-location") {
    return { location: "none" };
  }
  const clause = clauseAddressSchema.safeParse(entry.clause);
  const file = repoPathSchema.safeParse(entry.file);
  return clause.success && file.success
    ? {
        location: "input",
        input: {
          kind: "authorised-location",
          record: { clause: clause.data, file: file.data },
          entry: carried,
          answer: { reach: "whole-clause" },
        },
      }
    : { location: "unreadable", entry: carried };
};

export const baseStandingRecordsSource = (request: {
  readonly source: RecordsSource;
  readonly entries: VersionOneEntries;
  readonly catalogue: SymptomCatalogue;
}): RecordsSource => ({
  read: request.source.read,
  readAt: ({ revision }) => {
    const base = request.source.readAt({ revision });
    if (base.outcome === "failed") {
      return base;
    }
    const entries = request.entries.atBase({ revision });
    if (entries.outcome === "failed") {
      return entries;
    }
    const selection = request.entries.selectionAtBase({ revision });
    if (selection.outcome === "failed") {
      return selection;
    }
    const clauseChecks = createClauseChecks({ catalogues: [request.catalogue] });
    const locations = entries.value.map((each) => createLocationEntry({ base: each }));
    return {
      outcome: "ok",
      value: createBaseStandingRecords({
        base: base.value,
        selection: selection.value,
        inputs: locations.flatMap((each) => (each.location === "input" ? [each.input] : [])),
        unreadable: locations.flatMap((each) =>
          each.location === "unreadable" ? [each.entry] : [],
        ),
        debt: createCarriedDebtAtBase({
          entries: entries.value.map(({ carried }) => carried),
          clauseChecks,
        }),
        clauseChecks,
        content: createRuleContent({
          catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: request.catalogue }],
        }),
      }),
    };
  },
});

export const versionOneAwareRecordsSourceOf =
  (request: {
    readonly recordsSourceOf: RecordsSourceOf;
    readonly exceptionRepositoryOf: (request: {
      readonly repoRoot: AbsolutePath;
    }) => Pick<ExceptionRepository, "readAt">;
  }): RecordsSourceOf =>
  (folder) =>
    baseStandingRecordsSource({
      source: request.recordsSourceOf(folder),
      entries: versionOneEntriesOf({
        repository: request.exceptionRepositoryOf({ repoRoot: folder.repoRoot }),
        git: folder.git,
        repoRoot: folder.repoRoot,
      }),
      catalogue: folder.catalogue,
    });
