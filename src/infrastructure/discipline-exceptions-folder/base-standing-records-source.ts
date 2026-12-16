import type { CreateExceptionBaseReader } from "../../application/ports/records/exception-repository.ts";
import type {
  RecordsFolderRequest,
  RecordsSourceOf,
} from "../../application/ports/records/records-source-of.ts";
import { createHeldChecks } from "../../domain/language-layer/rule-content.ts";
import type { RecordsAtRevision } from "../../domain/records/hone-records/hone-record.ts";
import type { RecordsFolderFailure } from "../../domain/records/records-folder-failure.ts";
import { createBaseStandingRecords } from "../../domain/records/upgrade/base-standing-documents.ts";
import {
  type ClauseChecks,
  createClauseChecks,
} from "../../domain/records/upgrade/clause-checks.ts";
import type { BaseSelection } from "../../domain/records/upgrade/confined-at-base.ts";
import type {
  AuthorisedClauseCheck,
  RecordInput,
} from "../../domain/records/upgrade/records-mapping.ts";
import type { VersionOneClause } from "../../domain/records/upgrade/version-one-clauses.ts";
import type { VersionTwoLoadFailure } from "../../domain/report/load-failure.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { Result } from "../../domain/result.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import { ruleSetRootOf } from "../hone-config-file/rule-set-root.ts";
import { repoPathSchema } from "../hone-records-folder/repo-path.ts";
import {
  type TeamRuleSet,
  usedTeamRuleSetsOf,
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

type HeldClauseChecks = Result<ClauseChecks<AuthorisedClauseCheck>, "unread">;

const NO_CLAUSE_CHECKS: HeldClauseChecks = { outcome: "ok", value: new Map() };

const listSelectedRuleSets = (request: {
  readonly selection: BaseSelection;
}): readonly TeamRuleSet[] =>
  request.selection.presence === "present-in-base"
    ? usedTeamRuleSetsOf(request.selection.selection)
    : [];

const readRuleSetClauses = (request: {
  readonly folder: ToolFolder;
  readonly ruleSet: TeamRuleSet;
}): Result<readonly VersionOneClause[], VersionTwoLoadFailure> => {
  const { folder } = request;
  const ruleSet = { name: request.ruleSet.name };
  const root = ruleSetRootOf({ ...folder, ruleSet, ruleSets: [request.ruleSet] });
  return root.outcome === "failed"
    ? root
    : readVersionOneClauses({ ...folder, ruleSetRoot: root.value, ruleSet });
};

const readClauseChecks = (request: {
  readonly folder: ToolFolder;
  readonly selection: BaseSelection;
}): HeldClauseChecks => {
  const { folder } = request;
  const held = createHeldChecks({
    catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: folder.catalogue }],
  });
  const tool = readVersionOneClauses({
    ...folder,
    ruleSetRoot: folder.installRoot,
    ruleSet: TOOL_RULE_SET,
  });
  const teams = everyOk({
    entries: listSelectedRuleSets(request),
    resolve: (ruleSet) => readRuleSetClauses({ folder, ruleSet }),
  });
  return held.outcome === "ok" && tool.outcome === "ok" && teams.outcome === "ok"
    ? {
        outcome: "ok",
        value: createClauseChecks({
          clauses: [...tool.value, ...teams.value.flat()],
          checks: held.value,
        }),
      }
    : { outcome: "failed", error: "unread" };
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
  const clauseChecks =
    inputs.length === 0 && carveOuts.length === 0
      ? NO_CLAUSE_CHECKS
      : readClauseChecks({ folder: request.folder, selection: selection.value });
  return {
    outcome: "ok",
    value: createBaseStandingRecords({
      recordsFolder: request.recordsFolder,
      base: base.value,
      selection: selection.value,
      inputs: clauseChecks.outcome === "ok" ? inputs : [],
      unreadable: [
        ...locations.flatMap((each) => (each.location === "unreadable" ? [each.entry] : [])),
        ...(clauseChecks.outcome === "ok" ? [] : inputs.map(({ entry }) => entry)),
      ],
      carveOuts,
      clauseChecks: clauseChecks.outcome === "ok" ? clauseChecks.value : new Map(),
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
