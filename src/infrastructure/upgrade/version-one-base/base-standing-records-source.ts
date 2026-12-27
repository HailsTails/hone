import type {
  RecordsFolderRequest,
  RecordsSourceOf,
} from "../../../application/ports/records/records-source-of.ts";
import type {
  CarriedEntry,
  RecordsAtRevision,
} from "../../../application/ports/records/written-records.ts";
import type { CreateExceptionBaseReader } from "../../../application/ports/upgrade/exception-repository.ts";
import { createBaseStandingRecords } from "../../../domain/records/upgrade/base-standing-documents.ts";
import type { BaseSelection } from "../../../domain/records/upgrade/confined-at-base.ts";
import type { RecordInput } from "../../../domain/records/upgrade/records-mapping.ts";
import type { UpgradeReadFailure } from "../../../domain/records/upgrade/upgrade-read-failure.ts";
import {
  createHeldVersionOneContent,
  type HeldVersionOneContent,
  type VersionOneClause,
} from "../../../domain/records/upgrade/version-one-clauses.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import {
  type ClauseIndex,
  createClauseIndex,
  createMemberClauseIndex,
} from "../../../domain/rule-set/upgrade/clause-address.ts";
import { mapRuleSetToRoot } from "../../hone-config-file/rule-set-root.ts";
import { repoPathSchema } from "../../hone-records-folder/repo-path.ts";
import { RECORDS_FORMAT } from "../../hone-records-folder/writing/records-text.ts";
import { clauseAddressSchema } from "../discipline-exceptions-folder/clause-address.ts";
import { type TeamRuleSet, findUsedTeamRuleSets } from "../team-layout/version-one-team-layout.ts";
import { readVersionOneClauses } from "../version-one-clauses/read-version-one-clauses.ts";
import { mapEntriesToCarveOuts } from "./carve-out-entries.ts";
import {
  type BaseEntry,
  type VersionOneEntries,
  createVersionOneEntries,
} from "./version-one-entries.ts";

type LocationInput = Extract<RecordInput<CarriedEntry>, { readonly kind: "authorised-location" }>;

type LocationEntry =
  | { readonly location: "none" }
  | { readonly location: "input"; readonly input: LocationInput }
  | { readonly location: "unreadable"; readonly entry: CarriedEntry };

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

type ToolFolder = Pick<
  RecordsFolderRequest,
  "fileText" | "path" | "repoRoot" | "installRoot" | "content"
>;

type BaseVersionOne = Pick<HeldVersionOneContent<"correctUses">, "clauseChecks">;

const NO_VERSION_ONE: BaseVersionOne = { clauseChecks: createClauseIndex({ entries: [] }) };

const NO_CLAUSES: ClauseIndex<VersionOneClause> = createMemberClauseIndex({ members: [] });

const listSelectedRuleSets = (request: {
  readonly selection: BaseSelection;
}): readonly TeamRuleSet[] =>
  request.selection.presence === "present-in-base"
    ? findUsedTeamRuleSets(request.selection.selection)
    : [];

const readRuleSetClauses = (request: {
  readonly folder: ToolFolder;
  readonly ruleSet: TeamRuleSet;
}): Result<ClauseIndex<VersionOneClause>, UpgradeReadFailure> => {
  const { folder } = request;
  const ruleSet = { name: request.ruleSet.name };
  const root = mapRuleSetToRoot({ ...folder, ruleSet, ruleSets: [request.ruleSet] });
  return root.outcome === "failed"
    ? root
    : readVersionOneClauses({ ...folder, ruleSetRoot: root.value, ruleSet });
};

const readTeamClauses = (request: {
  readonly folder: ToolFolder;
  readonly selection: BaseSelection;
}): readonly ClauseIndex<VersionOneClause>[] =>
  listSelectedRuleSets(request).flatMap((ruleSet) => {
    const clauses = readRuleSetClauses({ folder: request.folder, ruleSet });
    return clauses.outcome === "ok" ? [clauses.value] : [];
  });

const readVersionOne = (request: {
  readonly folder: ToolFolder;
  readonly selection: BaseSelection;
}): BaseVersionOne => {
  const { folder } = request;
  const toolClauses = readVersionOneClauses({
    ...folder,
    ruleSetRoot: folder.installRoot,
    ruleSet: TOOL_RULE_SET,
  });
  const held = createHeldVersionOneContent({
    content: folder.content,
    versionOneClauses: [
      toolClauses.outcome === "ok" ? toolClauses.value : NO_CLAUSES,
      ...readTeamClauses(request),
    ],
  });
  return held.outcome === "ok" ? held.value : NO_VERSION_ONE;
};

export const createBaseStandingDocuments = <Failure>(request: {
  readonly recordsFolder: RepoPath;
  readonly base: Result<RecordsAtRevision, Failure>;
  readonly entries: VersionOneEntries<Failure>;
  readonly folder: ToolFolder;
}): Result<RecordsAtRevision, Failure> => {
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
  const locations = entries.value.map((each) => createLocationEntry({ base: each }));
  const inputs = locations.flatMap((each) => (each.location === "input" ? [each.input] : []));
  const carveOuts = mapEntriesToCarveOuts({ entries: entries.value.map(({ carried }) => carried) });
  const versionOne =
    inputs.length === 0 && carveOuts.length === 0
      ? NO_VERSION_ONE
      : readVersionOne({ folder: request.folder, selection: selection.value });
  const upgraded = createBaseStandingRecords({
    recordsFolder: request.recordsFolder,
    heldAtBase: new Set(base.value.documents.map(({ file }) => file)),
    selection: selection.value,
    inputs,
    unreadable: locations.flatMap((each) => (each.location === "unreadable" ? [each.entry] : [])),
    carveOuts,
    versionOne,
  });
  return {
    outcome: "ok",
    value: {
      documents: [
        ...base.value.documents,
        ...upgraded.documents.map((document) => RECORDS_FORMAT.mapUpgradedToWritten({ document })),
      ],
      unmapped: [...base.value.unmapped, ...upgraded.unmapped],
    },
  };
};

export const createVersionOneAwareRecordsSource =
  (request: {
    readonly recordsFolder: RepoPath;
    readonly selectionFile: RepoPath;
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
          recordsFolder: request.recordsFolder,
          base: source.readAt({ commit }),
          entries: createVersionOneEntries({
            selectionFile: request.selectionFile,
            readEntries: () => baseReader.readAt({ commit }),
            readText: ({ file }) =>
              folder.git.textInBase({ repoRoot: folder.repoRoot, commit, file }),
          }),
          folder,
        }),
    };
  };
