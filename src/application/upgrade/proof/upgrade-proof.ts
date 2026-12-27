import { failureDetailOf } from "../../../domain/failure-detail.ts";
import type { VersionOneContent } from "../../../domain/records/upgrade/version-one-clauses.ts";
import { runVerdictOf } from "../../../domain/report/report-sections.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { isAbsolutePath } from "../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { RecordsFormat } from "../../ports/records/records-format.ts";
import type { SettingsFileFormat } from "../../ports/settings/settings-file-format.ts";
import type { ProofEffects, RemovalEffects } from "../../ports/upgrade/proof-effect.ts";
import type {
  AfterWriting,
  ProofCarriedOver,
  ProofRefusal,
  RecordCommandsDone,
} from "../../ports/upgrade/proof-outcome.ts";
import type { ProofCheck, ProofRunFailure, ProofRuns } from "../../ports/upgrade/proof-runs.ts";
import type { RecordAnswerOracle } from "../../ports/upgrade/record-answer-oracle.ts";
import type { RecordCommands } from "../../ports/upgrade/record-commands.ts";
import type {
  VersionOneFiles,
  VersionOneReading,
} from "../../ports/upgrade/version-one-reading.ts";
import {
  writePatchedProjections,
  type VersionOneImportsMapping,
} from "../patching/projection-patching.ts";
import {
  type PlannedFile,
  type ProofQueries,
  type ProofWrites,
  restoredAfterRefusal,
  writtenProofFiles,
} from "../proof-writes/proof-writes.ts";
import {
  type RecordsRoot,
  filesStillPresentOf,
  projectionDeclarationsOf,
  recordsOutsideRoot,
  removeVersionOneFiles,
  type VersionOneRemoval,
} from "../proof-writes/version-one-removal.ts";
import { mapChangesToEffects } from "../record-commands/record-command-effects.ts";
import {
  runRecordCommands,
  type RecordCommandsState,
} from "../record-commands/record-commands-upgrade.ts";
import type { PlannedRepoFile } from "./planned-repo-file.ts";
import { replacementsOf } from "./projection-replacements.ts";
import type { VersionOneProjection } from "./team-config-finder.ts";
import { type ProjectionFilesOf, type UpgradePlan, createUpgradePlan } from "./upgrade-plan.ts";
import type {
  ProjectionsRefusal,
  VersionOneProjectionsOf,
  VersionOneProjectionsReading,
} from "./version-one-projections-reading.ts";

export type UpgradeProofRequest = {
  readonly queries: ProofQueries;
  readonly effects: ProofEffects & RemovalEffects;
  readonly oracle: RecordAnswerOracle;
  readonly runs: ProofRuns;
  readonly recordCommands: RecordCommands;
  readonly reading: VersionOneReading;
  readonly versionOneFiles: VersionOneFiles;
  readonly versionOne: VersionOneContent;
  readonly repoRoot: AbsolutePath;
  readonly trackedPaths: readonly RepoPath[];
  readonly projectionFilesOf: ProjectionFilesOf;
  readonly settingsFormat: Pick<SettingsFileFormat, "mapSettingsToDocument" | "mapDocumentToText">;
  readonly recordsFormat: RecordsFormat;
  readonly settingsFile: RepoPath;
  readonly recordsFolder: RepoPath;
  readonly versionOneProjectionsOf: VersionOneProjectionsOf;
  readonly mapVersionOneImports: VersionOneImportsMapping;
  readonly ruleSetLayout: RuleSetLayoutRemoval;
};

export type RuleSetLayoutRemoval = {
  readonly removed: readonly RepoPath[];
  readonly folders: readonly RepoPath[];
};

export type PlacedRepoFile = PlannedFile & { readonly file: RepoPath };

type Placed = {
  readonly files: readonly PlacedRepoFile[];
  readonly replacements: readonly PlannedFile[];
  readonly replaced: readonly RepoPath[];
  readonly removal: VersionOneRemoval;
};

const createUnplaceableRefusal = (request: { readonly file: RepoPath }): ProofRefusal => ({
  kind: "unplaceable-path",
  file: request.file,
  unrestored: [],
});

const createPlacedPath = (request: {
  readonly queries: ProofQueries;
  readonly repoRoot: AbsolutePath;
  readonly file: RepoPath;
}): Result<AbsolutePath, ProofRefusal> => {
  const joined = request.queries.path.join({ segments: [request.repoRoot, request.file] });
  return isAbsolutePath(joined)
    ? { outcome: "ok", value: joined }
    : { outcome: "failed", error: createUnplaceableRefusal({ file: request.file }) };
};

const createPlacedFile = (request: {
  readonly queries: ProofQueries;
  readonly repoRoot: AbsolutePath;
  readonly planned: PlannedRepoFile;
}): Result<PlacedRepoFile, ProofRefusal> => {
  const path = createPlacedPath({ ...request, file: request.planned.file });
  return path.outcome === "ok"
    ? {
        outcome: "ok",
        value: { file: request.planned.file, path: path.value, text: request.planned.text },
      }
    : path;
};

const mapResultsToValues = <Value>(request: {
  readonly results: readonly Result<Value, ProofRefusal>[];
}): Result<readonly Value[], ProofRefusal> => {
  const failed = request.results.find((settled) => settled.outcome === "failed");
  return (
    failed ?? {
      outcome: "ok",
      value: request.results.flatMap((settled) =>
        settled.outcome === "ok" ? [settled.value] : [],
      ),
    }
  );
};

export const createPlacedFiles = (request: {
  readonly queries: ProofQueries;
  readonly repoRoot: AbsolutePath;
  readonly files: readonly PlannedRepoFile[];
}): Result<readonly PlacedRepoFile[], ProofRefusal> =>
  mapResultsToValues({
    results: request.files.map((planned) =>
      createPlacedFile({ queries: request.queries, repoRoot: request.repoRoot, planned }),
    ),
  });

const createPlacedPaths = (request: {
  readonly queries: ProofQueries;
  readonly repoRoot: AbsolutePath;
  readonly files: readonly RepoPath[];
}): Result<readonly AbsolutePath[], ProofRefusal> =>
  mapResultsToValues({
    results: request.files.map((file) =>
      createPlacedPath({ queries: request.queries, repoRoot: request.repoRoot, file }),
    ),
  });

const createRecordsRoot = (request: UpgradeProofRequest): Result<RecordsRoot, ProofRefusal> => {
  const { queries, repoRoot, versionOneFiles } = request;
  if (versionOneFiles.recordsRoot.kind === "repository") {
    return { outcome: "ok", value: { kind: "repository", path: repoRoot } };
  }
  const folder = createPlacedPath({ queries, repoRoot, file: versionOneFiles.recordsRoot.folder });
  return folder.outcome === "ok"
    ? { outcome: "ok", value: { kind: "folder", path: folder.value } }
    : folder;
};

const createRemoval = (
  request: UpgradeProofRequest & {
    readonly projections: readonly VersionOneProjection[];
    readonly removed: readonly AbsolutePath[];
  },
): Result<VersionOneRemoval, ProofRefusal> => {
  const { queries, repoRoot, versionOneFiles, ruleSetLayout } = request;
  const recordsFiles = createPlacedPaths({
    queries,
    repoRoot,
    files: versionOneFiles.recordsFiles,
  });
  const recordsFolders = createPlacedPaths({
    queries,
    repoRoot,
    files: versionOneFiles.recordsFolders,
  });
  const ruleSetFiles = createPlacedPaths({ queries, repoRoot, files: ruleSetLayout.removed });
  const ruleSetFolders = createPlacedPaths({ queries, repoRoot, files: ruleSetLayout.folders });
  const recordsRoot = createRecordsRoot(request);
  const projections = mapResultsToValues({
    results: request.projections.map(({ projection }) =>
      createPlacedPath({ queries, repoRoot, file: projection }),
    ),
  });
  const settings = createPlacedPath({ queries, repoRoot, file: versionOneFiles.settings });
  if (recordsFiles.outcome === "failed") return recordsFiles;
  if (recordsFolders.outcome === "failed") return recordsFolders;
  if (ruleSetFiles.outcome === "failed") return ruleSetFiles;
  if (ruleSetFolders.outcome === "failed") return ruleSetFolders;
  if (recordsRoot.outcome === "failed") return recordsRoot;
  if (projections.outcome === "failed") return projections;
  if (settings.outcome === "failed") return settings;
  return {
    outcome: "ok",
    value: {
      recordsFiles: recordsFiles.value,
      recordsFolders: recordsFolders.value,
      recordsRoot: recordsRoot.value,
      projections: projections.value,
      declarations: projectionDeclarationsOf({
        projections: [...projections.value, ...request.removed],
        fileText: queries.fileText,
      }),
      settings: settings.value,
      ruleSetFiles: ruleSetFiles.value,
      ruleSetFolders: ruleSetFolders.value,
    },
  };
};

type ToPlace = UpgradeProofRequest & {
  readonly plan: UpgradePlan;
  readonly projections: readonly VersionOneProjection[];
  readonly removed: readonly AbsolutePath[];
  readonly replacements: readonly PlannedRepoFile[];
};

const createPlaced = (request: ToPlace): Result<Placed, ProofRefusal> => {
  const { queries, repoRoot, plan } = request;
  const writes = plan.projectionEntries.filter((entry) => entry.kind === "write");
  const files = createPlacedFiles({ queries, repoRoot, files: [...plan.files, ...writes] });
  const replacements = createPlacedFiles({ queries, repoRoot, files: request.replacements });
  const removal = createRemoval(request);
  if (files.outcome === "failed") return files;
  if (replacements.outcome === "failed") return replacements;
  if (removal.outcome === "failed") return removal;
  return {
    outcome: "ok",
    value: {
      files: files.value,
      replacements: replacements.value,
      replaced: request.replacements.map(({ file }) => file),
      removal: removal.value,
    },
  };
};

const createRemovedPaths = (request: {
  readonly queries: ProofQueries;
  readonly repoRoot: AbsolutePath;
  readonly removed: readonly RepoPath[];
}): Result<readonly AbsolutePath[], ProofRefusal> =>
  createPlacedPaths({
    queries: request.queries,
    repoRoot: request.repoRoot,
    files: request.removed,
  });

const mapProjectionsRefusalToProofRefusal = (request: {
  readonly refusal: ProjectionsRefusal;
}): ProofRefusal => {
  const { refusal } = request;
  switch (refusal.kind) {
    case "project-failed":
      return {
        kind: "version-one-project-failed",
        failure: refusal.failure,
        unrestored: [],
      };
    case "team-config-refused":
    case "slice-left-in-place":
      return { kind: "plan-refused", refusal, unrestored: [] };
  }
};

type Written = {
  readonly plan: UpgradePlan;
  readonly placed: Placed;
  readonly writes: ProofWrites;
  readonly removed: readonly AbsolutePath[];
};

type CheckPasses = {
  readonly check: "passes";
  readonly written: readonly RepoPath[];
  readonly commandsDone: RecordCommandsDone;
};

const runVersionTwoCheck = async (
  request: UpgradeProofRequest & { readonly state: RecordCommandsState },
): Promise<Result<ProofCheck, ProofRunFailure>> => {
  try {
    return await request.runs.versionTwo({ written: request.state.written });
  } catch (thrown: unknown) {
    return {
      outcome: "failed",
      error: { kind: "run-failed", detail: failureDetailOf({ thrown }) },
    };
  }
};

type CheckVerdict =
  | { readonly verdict: "passes" }
  | { readonly verdict: "refused"; readonly refusal: ProofRefusal };

const mapCheckToVerdict = (request: {
  readonly checked: Result<ProofCheck, ProofRunFailure>;
}): CheckVerdict => {
  const { checked } = request;
  if (checked.outcome === "failed") {
    return {
      verdict: "refused",
      refusal: {
        kind: "version-two-run-failed",
        failure: checked.error,
        unrestored: [],
      },
    };
  }
  const { report, failing } = checked.value;
  if (report.misnamed.length > 0) {
    return {
      verdict: "refused",
      refusal: {
        kind: "directives-name-no-check",
        directives: report.misnamed,
        unrestored: [],
      },
    };
  }
  return runVerdictOf({ report }) === "fail"
    ? {
        verdict: "refused",
        refusal: { kind: "check-failed", failing, unrestored: [] },
      }
    : { verdict: "passes" };
};

const runCheckAfterCommands = async (
  request: UpgradeProofRequest & { readonly state: RecordCommandsState },
): Promise<Result<CheckPasses, ProofRefusal>> => {
  const { effects, state } = request;
  const checked = mapCheckToVerdict({ checked: await runVersionTwoCheck(request) });
  return checked.verdict === "passes"
    ? {
        outcome: "ok",
        value: { check: "passes", written: state.written, commandsDone: state.commandsDone },
      }
    : {
        outcome: "failed",
        error: restoredAfterRefusal({ effects, writes: state.writes, refusal: checked.refusal }),
      };
};

const runRecordCommandsAndCheck = async (
  request: UpgradeProofRequest & Written,
): Promise<Result<CheckPasses, ProofRefusal>> => {
  const commandsDone = await runRecordCommands({
    queries: request.queries,
    effects: request.effects,
    commands: request.recordCommands,
    repoRoot: request.repoRoot,
    writes: request.writes,
    written: request.placed.files.map(({ file }) => file),
  });
  return commandsDone.outcome === "failed"
    ? commandsDone
    : runCheckAfterCommands({ ...request, state: commandsDone.value });
};

const runVersionOneRemoval = (
  request: UpgradeProofRequest & Written & { readonly passing: CheckPasses },
): Result<ProofCarriedOver, ProofRefusal> => {
  const carried: AfterWriting = {
    written: request.passing.written,
    replaced: request.placed.replaced,
    records: request.plan.lines,
    drops: request.plan.drops,
    commandsDone: request.passing.commandsDone,
  };
  const removed = removeVersionOneFiles({
    path: request.queries.path,
    effects: request.effects,
    removal: request.placed.removal,
  });
  return removed.outcome === "failed"
    ? {
        outcome: "failed",
        error: {
          kind: "removal-failed",
          failure: removed.error,
          remaining: filesStillPresentOf({
            removal: request.placed.removal,
            failure: removed.error,
          }),
          ...carried,
        },
      }
    : {
        outcome: "ok",
        value: {
          ...carried,
          removed: {
            ...removed.value,
            files: [
              ...request.removed,
              ...request.writes
                .filter((write) => write.kind === "file-removed")
                .map(({ path }) => path),
              ...removed.value.files,
            ],
          },
        },
      };
};

const writeAndCheck = async (
  request: UpgradeProofRequest & Omit<Written, "writes">,
): Promise<Result<ProofCarriedOver, ProofRefusal>> => {
  const removals = mapChangesToEffects({
    queries: request.queries,
    repoRoot: request.repoRoot,
    changes: {
      write: [],
      remove: request.plan.projectionEntries
        .filter((entry) => entry.kind === "remove")
        .map(({ file }) => file),
    },
  });
  if (removals.outcome === "failed") return removals;
  const writes = writtenProofFiles({
    queries: request.queries,
    effects: request.effects,
    files: request.placed.files,
    replacements: request.placed.replacements,
    following: removals.value.effects,
  });
  if (writes.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "write-refused", ...writes.error },
    };
  }
  const written: UpgradeProofRequest & Written = { ...request, writes: writes.value };
  const passing = await runRecordCommandsAndCheck(written);
  return passing.outcome === "failed"
    ? passing
    : runVersionOneRemoval({ ...written, passing: passing.value });
};

type Projected = {
  readonly projections: readonly VersionOneProjection[];
  readonly removed: readonly AbsolutePath[];
};

const runAfterProjecting = async (
  request: UpgradeProofRequest & Projected & { readonly plan: UpgradePlan },
): Promise<Result<ProofCarriedOver, ProofRefusal>> => {
  const replacements = replacementsOf({
    projections: request.projections,
    projected: request.plan.projected,
  });
  if (replacements.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "plan-refused",
        refusal: replacements.error,
        unrestored: [],
      },
    };
  }
  const placed = createPlaced({ ...request, replacements: replacements.value });
  if (placed.outcome === "failed") {
    return placed;
  }
  const outside = recordsOutsideRoot({ path: request.queries.path, removal: placed.value.removal });
  if (outside !== undefined) {
    return {
      outcome: "failed",
      error: { kind: "removal-refused", failure: outside, unrestored: [] },
    };
  }
  return writeAndCheck({ ...request, placed: placed.value });
};

const runProof = async (
  request: UpgradeProofRequest & Projected,
): Promise<Result<ProofCarriedOver, ProofRefusal>> => {
  const answered = await request.oracle.answer({
    records: request.reading.heads.map(({ record }) => record),
  });
  if (answered.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "oracle-failed",
        failure: answered.error,
        unrestored: [],
      },
    };
  }
  const plan = await createUpgradePlan({
    reading: request.reading,
    answered: answered.value,
    versionOne: request.versionOne,
    projectionFilesOf: request.projectionFilesOf,
    settingsFormat: request.settingsFormat,
    recordsFormat: request.recordsFormat,
    settingsFile: request.settingsFile,
    recordsFolder: request.recordsFolder,
  });
  if (plan.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "plan-refused", refusal: plan.error, unrestored: [] },
    };
  }
  const before = await request.runs.versionOne();
  if (before.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "version-one-run-failed",
        failure: before.error,
        unrestored: [],
      },
    };
  }
  if (before.value.uncovered.length > 0) {
    return {
      outcome: "failed",
      error: {
        kind: "version-one-uncovered",
        clauses: before.value.uncovered,
        unrestored: [],
      },
    };
  }
  return runAfterProjecting({ ...request, plan: plan.value });
};

const createProofCarriedOver = async (
  request: UpgradeProofRequest & { readonly projectionsReading: VersionOneProjectionsReading },
): Promise<Result<ProofCarriedOver, ProofRefusal>> => {
  const reading = request.projectionsReading;
  const removed = createRemovedPaths({
    queries: request.queries,
    repoRoot: request.repoRoot,
    removed: reading.removed,
  });
  if (removed.outcome === "failed") {
    return removed;
  }
  if (reading.outcome.outcome === "failed") {
    return {
      outcome: "failed",
      error: mapProjectionsRefusalToProofRefusal({ refusal: reading.outcome.error }),
    };
  }
  return runProof({
    ...request,
    projections: reading.outcome.value,
    removed: removed.value,
  });
};

export const upgradeProof = async (
  request: UpgradeProofRequest,
): Promise<Result<ProofCarriedOver, ProofRefusal>> => {
  const { queries, effects, repoRoot, trackedPaths } = request;
  const patches = await writePatchedProjections({
    mapImports: request.mapVersionOneImports,
    queries,
    effects,
    repoRoot,
    trackedPaths,
  });
  if (patches.outcome === "failed") {
    return patches;
  }
  const projectionsReading = await request.versionOneProjectionsOf();
  const proven = await createProofCarriedOver({ ...request, projectionsReading });
  return proven.outcome === "ok"
    ? proven
    : {
        outcome: "failed",
        error: restoredAfterRefusal({
          effects,
          writes: [...patches.value, ...projectionsReading.written],
          refusal: proven.error,
        }),
      };
};
