import type { RecordsFormat } from "../../application/ports/records/records-format.ts";
import type { RecordsStore } from "../../application/ports/records/records-store.ts";
import type { WrittenRecordsEdit } from "../../application/ports/records/written-records.ts";
import type { SettingsListEditor } from "../../application/ports/settings/settings-list-editor.ts";
import type { SettingsText } from "../../application/ports/settings/settings-text.ts";
import type {
  RecordCommandChanges,
  RecordCommands,
  CommandRunFailure,
  WrittenFiles,
} from "../../application/ports/upgrade/record-commands.ts";
import { createVersionTwoProjection } from "../../application/projection/version-two-projection.ts";
import { createPlannedAssessment } from "../../application/run/planned-assessment.ts";
import type { TouchedMeasuring } from "../../application/run/touched-set/touched-scope.ts";
import {
  createVersionTwoInputs,
  type VersionTwoRun,
  type VersionTwoStages,
  runVersionTwo,
} from "../../application/run/version-two-run.ts";
import { mapRemovalsToEdit } from "../../domain/records/hone-records/records-edit.ts";
import { mapStaleRecordsToWrittenCarried } from "../../domain/records/upgrade/written-carried-stale.ts";
import { createRunLoadFailure, type RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import { mapStaleEntriesToRecords } from "../../domain/report/stale-records.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import { NO_BASE_REQUESTED } from "../../domain/repository/base-request.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { Result } from "../../domain/result.ts";
import {
  type RecordsSourceFor,
  type VersionTwoRecordInput,
  runVersionTwoPruneDebt,
  runVersionTwoRecordDebt,
} from "../version-two-record-commands.ts";

export type FoundTreeReach = {
  readonly stages: VersionTwoStages;
  readonly recordsSourceFor: RecordsSourceFor;
};

export type RecordCommandsRequest = {
  readonly reach: (request: WrittenFiles) => FoundTreeReach;
  readonly repoRoot: AbsolutePath;
  readonly recordsFolder: RepoPath;
  readonly settingsText: SettingsText;
  readonly settingsFile: RepoPath;
  readonly settingsListEditor: SettingsListEditor;
  readonly projectCommand: string;
  readonly recordsFormat: RecordsFormat;
};

type CapturingSettingsText = {
  readonly settingsText: SettingsText;
  readonly written: () => readonly string[];
};

const createCapturingSettingsText = (settingsText: SettingsText): CapturingSettingsText => {
  const written: string[] = [];
  return {
    settingsText: {
      read: settingsText.read,
      write: ({ text }) => {
        written.push(text);
        return { outcome: "ok", value: undefined };
      },
    },
    written: () => written,
  };
};

type CapturingStore = {
  readonly store: RecordsStore;
  readonly edits: () => readonly WrittenRecordsEdit[];
};

const NO_CHANGES: RecordCommandChanges = { write: [], remove: [] };

const createCapturingStore = (): CapturingStore => {
  const edits: WrittenRecordsEdit[] = [];
  return {
    store: {
      apply: ({ edit }) => {
        edits.push(edit);
        return { outcome: "ok", value: undefined };
      },
    },
    edits: () => edits,
  };
};

const mapEditsToChanges = (request: {
  readonly edits: readonly WrittenRecordsEdit[];
  readonly recordsFormat: RecordsFormat;
}): RecordCommandChanges => ({
  write: request.edits.flatMap(({ write }) =>
    write.map(({ file, document }) => ({
      file,
      text: request.recordsFormat.mapDocumentToText({ document }),
    })),
  ),
  remove: request.edits.flatMap(({ remove }) => remove),
});

const runFailed = (request: {
  readonly failure: RunLoadFailure;
}): Result<never, CommandRunFailure> => ({
  outcome: "failed",
  error: { kind: "run-failed", failure: request.failure },
});

const createRecordInput = (
  request: RecordCommandsRequest & {
    readonly proofWritten: WrittenFiles;
    readonly store: RecordsStore;
  },
): VersionTwoRecordInput => {
  const reach = request.reach(request.proofWritten);
  return {
    stages: reach.stages,
    repoRoot: request.repoRoot,
    requested: NO_BASE_REQUESTED,
    recordsSourceFor: reach.recordsSourceFor,
    recordsStoreOf: () => request.store,
    recordsFolder: request.recordsFolder,
  };
};

const runProject = async (
  request: RecordCommandsRequest & { readonly proofWritten: WrittenFiles },
): Promise<Result<RecordCommandChanges, CommandRunFailure>> => {
  const projected = await createVersionTwoProjection({
    stages: request.reach(request.proofWritten).stages,
  });
  return projected.outcome === "failed"
    ? runFailed({ failure: projected.error })
    : {
        outcome: "ok",
        value: {
          write: projected.value.flatMap((entry) =>
            entry.kind === "write" ? [{ file: entry.file, text: entry.text }] : [],
          ),
          remove: projected.value.flatMap((entry) => (entry.kind === "remove" ? [entry.file] : [])),
        },
      };
};

export const runOverFoundTree = async (request: {
  readonly stages: VersionTwoStages;
  readonly measuring: TouchedMeasuring;
}): Promise<Result<VersionTwoRun, RunLoadFailure>> => {
  const inputs = createVersionTwoInputs({ stages: request.stages, requested: NO_BASE_REQUESTED });
  if (inputs.outcome === "failed") return inputs;
  const { runSettings } = inputs.value.settings;
  const planned = createPlannedAssessment({
    assessment: runSettings.assessment,
    baseRequest: inputs.value.request,
    checks: inputs.value.settings.selection.selected,
  });
  if (planned.outcome === "failed") return planned;
  return runVersionTwo({
    stages: request.stages,
    inputs: inputs.value,
    plan: {
      assessment: planned.value,
      reportOutput: runSettings.reportOutput,
      measuring: request.measuring,
      typedChecks: undefined,
    },
  });
};

const runRemoveCarried = async (
  request: RecordCommandsRequest & { readonly proofWritten: WrittenFiles },
): ReturnType<RecordCommands["removeCarried"]> => {
  const reach = request.reach(request.proofWritten);
  const run = await runOverFoundTree({ stages: reach.stages, measuring: "always" });
  if (run.outcome === "failed") return runFailed({ failure: run.error });
  const { report, content } = run.value;
  if (report.unmeasured.length > 0) {
    return { outcome: "failed", error: { kind: "run-unmeasured", unmeasured: report.unmeasured } };
  }
  const carried = mapStaleRecordsToWrittenCarried({
    stale: mapStaleEntriesToRecords(report),
    written: request.proofWritten.written,
  });
  if (carried.length === 0) {
    return { outcome: "ok", value: { changes: NO_CHANGES, done: [] } };
  }
  const held = reach.recordsSourceFor({ content }).read();
  if (held.outcome === "failed") {
    return runFailed({
      failure: createRunLoadFailure({
        source: { kind: "records-folder", failure: held.error },
      }),
    });
  }
  const edit = held.value.mapEditToWritten({
    edit: mapRemovalsToEdit({
      documents: held.value.documents,
      places: carried.map(({ place }) => place),
    }),
  });
  return edit.outcome === "failed"
    ? runFailed({ failure: createRunLoadFailure({ source: edit.error }) })
    : {
        outcome: "ok",
        value: {
          changes: mapEditsToChanges({ edits: [edit.value], recordsFormat: request.recordsFormat }),
          done: carried,
        },
      };
};

const runRecordDebt = async (
  request: RecordCommandsRequest & { readonly proofWritten: WrittenFiles },
): ReturnType<RecordCommands["recordDebt"]> => {
  const capturing = createCapturingStore();
  const recorded = await runVersionTwoRecordDebt({
    ...createRecordInput({ ...request, store: capturing.store }),
    leave: [],
    projectCommand: request.projectCommand,
  });
  return recorded.outcome === "failed"
    ? runFailed({ failure: recorded.error })
    : {
        outcome: "ok",
        value: {
          changes: mapEditsToChanges({
            edits: capturing.edits(),
            recordsFormat: request.recordsFormat,
          }),
          done: {
            outcomes: recorded.value.outcomes,
            recounted: recorded.value.recounted,
            increased: recorded.value.increased,
          },
        },
      };
};

const runPruneDebt = async (
  request: RecordCommandsRequest & { readonly proofWritten: WrittenFiles },
): ReturnType<RecordCommands["pruneDebt"]> => {
  const capturing = createCapturingStore();
  const settings = createCapturingSettingsText(request.settingsText);
  const pruned = await runVersionTwoPruneDebt({
    ...createRecordInput({ ...request, store: capturing.store }),
    forfeiture: undefined,
    projectCommand: request.projectCommand,
    settingsText: settings.settingsText,
    settingsListEditor: request.settingsListEditor,
  });
  if (pruned.outcome === "failed") {
    return runFailed({ failure: pruned.error });
  }
  const changes = mapEditsToChanges({
    edits: capturing.edits(),
    recordsFormat: request.recordsFormat,
  });
  return {
    outcome: "ok",
    value: {
      changes: {
        ...changes,
        write: [
          ...changes.write,
          ...settings.written().map((text) => ({ file: request.settingsFile, text })),
        ],
      },
      done: {
        debts: pruned.value.debts,
        records: pruned.value.records,
        excludes: pruned.value.excludes,
        fixtures: pruned.value.fixtures,
      },
    },
  };
};

export const createRecordCommands = (request: RecordCommandsRequest): RecordCommands => ({
  project: (proofWritten) => runProject({ ...request, proofWritten }),
  removeCarried: (proofWritten) => runRemoveCarried({ ...request, proofWritten }),
  recordDebt: (proofWritten) => runRecordDebt({ ...request, proofWritten }),
  pruneDebt: (proofWritten) => runPruneDebt({ ...request, proofWritten }),
});
