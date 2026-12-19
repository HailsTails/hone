import type { CreateExceptionBaseReader } from "../../application/ports/records/exception-repository.ts";
import type {
  RecordsFolderRequest,
  RecordsSourceOf,
} from "../../application/ports/records/records-source-of.ts";
import type { SymptomCatalogue } from "../../domain/language-layer/symptom-catalogue.ts";
import type { RecordsAtRevision } from "../../domain/records/hone-records/hone-record.ts";
import type { RecordsFolderFailure } from "../../domain/records/records-folder-failure.ts";
import { createBaseStandingRecords } from "../../domain/records/upgrade/base-standing-documents.ts";
import type { BaseSelection } from "../../domain/records/upgrade/confined-at-base.ts";
import type { RecordInput } from "../../domain/records/upgrade/records-mapping.ts";
import {
  createVersionOneContent,
  type HeldVersionOneContent,
  type UpgradeCatalogue,
  type VersionOneClause,
} from "../../domain/records/upgrade/version-one-clauses.ts";
import type { VersionTwoLoadFailure } from "../../domain/report/load-failure.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { Result } from "../../domain/result.ts";
import {
  type ClauseIndex,
  TOOL_RULE_SET,
  createClauseIndex,
  createMemberClauseIndex,
} from "../../domain/rule-set/clause-address.ts";
import { ruleSetRootOf } from "../hone-config-file/rule-set-root.ts";
import { repoPathSchema } from "../hone-records-folder/repo-path.ts";
import {
  type TeamRuleSet,
  findUsedTeamRuleSets,
} from "../upgrade/team-layout/version-one-team-layout.ts";
import { readVersionOneClauses } from "../upgrade/version-one-clauses/read-version-one-clauses.ts";
import { mapEntriesToCarveOuts } from "./carve-out-entries.ts";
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

type ToolFolder = Pick<
  RecordsFolderRequest,
  "fileText" | "path" | "repoRoot" | "installRoot" | "catalogue"
>;

type BaseVersionOne = Pick<HeldVersionOneContent<"correctUses">, "clauseChecks">;

const NO_VERSION_ONE: BaseVersionOne = { clauseChecks: createClauseIndex({ entries: [] }) };

const NO_CLAUSES: ClauseIndex<VersionOneClause> = createMemberClauseIndex({ members: [] });

const HELD_BY_THE_FOLDER_CATALOGUE: SymptomCatalogue = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [],
  symptoms: [],
  reviewOnlyChecks: [],
  checks: [],
  namedBans: [],
};

const listSelectedRuleSets = (request: {
  readonly selection: BaseSelection;
}): readonly TeamRuleSet[] =>
  request.selection.presence === "present-in-base"
    ? findUsedTeamRuleSets(request.selection.selection)
    : [];

const readRuleSetClauses = (request: {
  readonly folder: ToolFolder;
  readonly ruleSet: TeamRuleSet;
}): Result<ClauseIndex<VersionOneClause>, VersionTwoLoadFailure> => {
  const { folder } = request;
  const ruleSet = { name: request.ruleSet.name };
  const root = ruleSetRootOf({ ...folder, ruleSet, ruleSets: [request.ruleSet] });
  return root.outcome === "failed"
    ? root
    : readVersionOneClauses({ ...folder, ruleSetRoot: root.value, ruleSet });
};

const readTeamCatalogues = (request: {
  readonly folder: ToolFolder;
  readonly selection: BaseSelection;
}): readonly UpgradeCatalogue[] =>
  listSelectedRuleSets(request).flatMap((ruleSet) => {
    const clauses = readRuleSetClauses({ folder: request.folder, ruleSet });
    return clauses.outcome === "ok"
      ? [
          {
            ruleSet: { name: ruleSet.name },
            catalogue: HELD_BY_THE_FOLDER_CATALOGUE,
            versionOneClauses: clauses.value,
          },
        ]
      : [];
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
  const { held } = createVersionOneContent({
    catalogues: [
      {
        ruleSet: TOOL_RULE_SET,
        catalogue: folder.catalogue,
        versionOneClauses: toolClauses.outcome === "ok" ? toolClauses.value : NO_CLAUSES,
      },
      ...readTeamCatalogues(request),
    ],
  });
  return held.outcome === "ok" ? held.value : NO_VERSION_ONE;
};

export const createBaseStandingDocuments = (request: {
  readonly recordsFolder: RepoPath;
  readonly base: Result<RecordsAtRevision, RecordsFolderFailure>;
  readonly entries: VersionOneEntries;
  readonly folder: ToolFolder;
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
  const locations = entries.value.map((each) => createLocationEntry({ base: each }));
  const inputs = locations.flatMap((each) => (each.location === "input" ? [each.input] : []));
  const carveOuts = mapEntriesToCarveOuts({ entries: entries.value.map(({ carried }) => carried) });
  const versionOne =
    inputs.length === 0 && carveOuts.length === 0
      ? NO_VERSION_ONE
      : readVersionOne({ folder: request.folder, selection: selection.value });
  return {
    outcome: "ok",
    value: createBaseStandingRecords({
      recordsFolder: request.recordsFolder,
      base: base.value,
      selection: selection.value,
      inputs,
      unreadable: locations.flatMap((each) => (each.location === "unreadable" ? [each.entry] : [])),
      carveOuts,
      versionOne,
    }),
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
