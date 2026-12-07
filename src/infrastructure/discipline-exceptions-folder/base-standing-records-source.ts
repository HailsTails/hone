import type { CreateExceptionBaseReader } from "../../application/ports/records/exception-repository.ts";
import type { RecordsSourceOf } from "../../application/ports/records/records-source-of.ts";
import { createClauseChecks } from "../../domain/language-layer/clause-checks.ts";
import { createRuleContent } from "../../domain/language-layer/rule-content.ts";
import type { SymptomCatalogue } from "../../domain/language-layer/symptom-catalogue.ts";
import type { RecordsAtRevision } from "../../domain/records/hone-records/hone-record.ts";
import type { RecordsFolderFailure } from "../../domain/records/records-folder-failure.ts";
import {
  createBaseEntryStanding,
  mapStandingsToHeldDocuments,
  mapStandingsToUnmappedEntries,
} from "../../domain/records/upgrade/base-standing-documents.ts";
import type { RecordInput } from "../../domain/records/upgrade/records-mapping.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../domain/result.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { repoPathSchema } from "../hone-records-folder/repo-path.ts";
import { createCarriedDebtAtBase } from "./carried-debt-at-base.ts";
import { clauseAddressSchema } from "./clause-address.ts";
import {
  type BaseEntry,
  type VersionOneEntries,
  type VersionOneEntry,
  createVersionOneEntries,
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

export const createBaseStandingDocuments = (request: {
  readonly base: Result<RecordsAtRevision, RecordsFolderFailure>;
  readonly entries: VersionOneEntries;
  readonly catalogue: SymptomCatalogue;
}): Result<RecordsAtRevision, RecordsFolderFailure> => {
  const { base } = request;
  if (base.outcome === "failed") {
    return base;
  }
  const entries = request.entries.atBase();
  if (entries.outcome === "failed") {
    return entries;
  }
  const selection = request.entries.selectionAtBase();
  if (selection.outcome === "failed") {
    return selection;
  }
  const clauseChecks = createClauseChecks({ catalogues: [request.catalogue] });
  const content = createRuleContent({
    catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: request.catalogue }],
  });
  const locations = entries.value.map((each) => createLocationEntry({ base: each }));
  const standings = locations
    .flatMap((each) => (each.location === "input" ? [each.input] : []))
    .map((input) =>
      createBaseEntryStanding({ selection: selection.value, input, clauseChecks, content }),
    );
  const debt = createCarriedDebtAtBase({
    entries: entries.value.map(({ carried }) => carried),
    clauseChecks,
  });
  const heldAtBase = new Set(base.value.documents.map(({ file }) => file));
  const absentAtBase = [
    ...mapStandingsToHeldDocuments({ standings }).map(({ file, version, records }) => ({
      file,
      document: { version, records },
    })),
    ...debt.documents,
  ].filter(({ file }) => !heldAtBase.has(file));
  return {
    outcome: "ok",
    value: {
      documents: [...base.value.documents, ...absentAtBase],
      unmapped: [
        ...base.value.unmapped,
        ...locations.flatMap((each) => (each.location === "unreadable" ? [each.entry] : [])),
        ...mapStandingsToUnmappedEntries({ standings }),
        ...debt.unmapped,
      ],
    },
  };
};

export const createVersionOneAwareRecordsSource =
  (request: {
    readonly recordsSourceOf: RecordsSourceOf;
    readonly createExceptionBaseReader: CreateExceptionBaseReader;
  }): RecordsSourceOf =>
  (folder) => {
    const source = request.recordsSourceOf(folder);
    const baseReader = request.createExceptionBaseReader({ repoRoot: folder.repoRoot });
    return {
      read: source.read,
      readAt: ({ commit }) =>
        createBaseStandingDocuments({
          base: source.readAt({ commit }),
          entries: createVersionOneEntries({
            readEntries: () => baseReader.readAt({ commit }),
            readText: ({ file }) =>
              folder.git.textInBase({ repoRoot: folder.repoRoot, commit, file }),
          }),
          catalogue: folder.catalogue,
        }),
    };
  };
