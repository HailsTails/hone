import type {
  AuthoriseIntent,
  AuthoriseOutcome,
  AuthoriseRequest,
} from "../application/ports/authorising.ts";
import type { RecordsEditor } from "../application/ports/records/records-editor.ts";
import type { RecordsReader } from "../application/ports/records/records-reader.ts";
import type { RecordsSource } from "../application/ports/records/records-source.ts";
import type { RecordsStoreOf } from "../application/ports/records/records-store.ts";
import type { ExcludeEntriesEditor } from "../application/ports/settings/exclude-entries-editor.ts";
import type { SettingsText } from "../application/ports/settings/settings-text.ts";
import {
  authorise,
  pruneDebt,
  type RecordCommandFailure,
  recordDebt,
} from "../application/records/record-commands.ts";
import { refreshableProjectionOf } from "../application/run/engines/engine-states.ts";
import { createPlannedAssessment } from "../application/run/planned-assessment.ts";
import {
  readSettledCatalogue,
  createVersionTwoInputs,
  mapInputsToForfeiture,
  type VersionTwoPlan,
  type VersionTwoRun,
  type VersionTwoStages,
  runVersionTwo,
} from "../application/run/version-two-run.ts";
import { removeExcludeEntries } from "../application/settings/remove-exclude-entries.ts";
import type { SymptomCatalogue } from "../domain/language-layer/symptom-catalogue.ts";
import type { IncreasedTotal } from "../domain/records/answering/check-totals.ts";
import type { DebtOutcome } from "../domain/records/debt/debt-effects.ts";
import type { PruneOutcome } from "../domain/records/debt/prune-outcome.ts";
import type { RecountedDebt, UnraisedDebt } from "../domain/records/debt/recounted-debt.ts";
import type { RecordRepointing } from "../domain/records/hone-records/records-edit.ts";
import { type RunLoadFailure, createRunLoadFailure } from "../domain/report/run-load-failure.ts";
import type { AbsolutePath } from "../domain/repository/absolute-path-types.ts";
import type { RequestedBase } from "../domain/repository/base-request.ts";
import type { RepoPath } from "../domain/repository/repo-path-types.ts";
import type { ResolvedBase } from "../domain/repository/resolved-base.ts";
import type { Result } from "../domain/result.ts";
import {
  type Assessment,
  assessmentInEffect,
  type ForfeitureAssessment,
} from "../domain/settings/assessment.ts";

export type RecordsSourceFor = (request: {
  readonly catalogue: SymptomCatalogue;
}) => Pick<RecordsSource, "read">;

export type RecordedDebt = {
  readonly outcomes: readonly DebtOutcome[];
  readonly moved: readonly RecordRepointing[];
  readonly recounted: readonly RecountedDebt[];
  readonly unraised: readonly UnraisedDebt[];
  readonly increased: readonly IncreasedTotal[];
  readonly base: ResolvedBase;
};

export type PrunedDebtRun = PruneOutcome & { readonly base: ResolvedBase };

const UNASSESSED: Assessment = { forfeiture: "elsewhere" };

export type VersionTwoRecordInput = {
  readonly stages: VersionTwoStages;
  readonly repoRoot: AbsolutePath;
  readonly requested: RequestedBase;
  readonly recordsSourceFor: RecordsSourceFor;
  readonly recordsStoreOf: RecordsStoreOf;
  readonly recordsFolder: RepoPath;
  readonly recordsReader: RecordsReader;
  readonly recordsEditor: RecordsEditor;
};

const recordFailureOf = <Value>(request: {
  readonly recorded: Result<Value, RecordCommandFailure>;
}): Result<Value, RunLoadFailure> =>
  request.recorded.outcome === "failed"
    ? {
        outcome: "failed",
        error: createRunLoadFailure({ source: request.recorded.error }),
      }
    : request.recorded;

type ProjectCommand = { readonly projectCommand: string };

const runOverCurrentProjection = async (
  request: ProjectCommand & {
    readonly stages: VersionTwoStages;
    readonly inputs: Parameters<typeof runVersionTwo>[0]["inputs"];
    readonly plan: VersionTwoPlan;
  },
): Promise<Result<VersionTwoRun, RunLoadFailure>> => {
  const run = await runVersionTwo(request);
  if (run.outcome === "failed") {
    return run;
  }
  const { report } = run.value;
  const stale = refreshableProjectionOf({
    problems: report["projection-problems"],
    unmeasured: report.unmeasured,
  });
  return stale === undefined
    ? run
    : {
        outcome: "failed",
        error: {
          context: "shared",
          failure: {
            kind: "projection-stale",
            problem: stale,
            projectCommand: request.projectCommand,
          },
        },
      };
};

export const runVersionTwoRecordDebt = async (
  request: VersionTwoRecordInput &
    ProjectCommand & {
      readonly leave: readonly RepoPath[];
    },
): Promise<Result<RecordedDebt, RunLoadFailure>> => {
  const inputs = createVersionTwoInputs(request);
  if (inputs.outcome === "failed") return inputs;
  const configured = inputs.value.settings.runSettings;
  const planned = createPlannedAssessment({
    assessment: inputs.value.request.kind === "none" ? UNASSESSED : configured.assessment,
    baseRequest: inputs.value.request,
    checks: inputs.value.settings.selection.selected,
  });
  if (planned.outcome === "failed") return planned;
  const run = await runOverCurrentProjection({
    stages: request.stages,
    projectCommand: request.projectCommand,
    inputs: inputs.value,
    plan: { assessment: planned.value, reportOutput: configured.reportOutput, measuring: "always" },
  });
  if (run.outcome === "failed") {
    return run;
  }
  const { catalogue, engines, report, runs, touched, moved, records } = run.value;
  const recorded = recordFailureOf({
    recorded: recordDebt({
      ports: {
        source: request.recordsSourceFor({ catalogue }),
        store: request.recordsStoreOf({ repoRoot: request.repoRoot }),
        recordsFolder: request.recordsFolder,
        recordsEditor: request.recordsEditor,
      },
      run: {
        report,
        runs,
        engines,
        touched,
        totals: report.judged === "counted-debt" ? report.checkTotals : [],
        baselined: report.judged === "counted-debt" ? report.baselined : [],
        moved,
        records,
        leave: request.leave,
      },
    }),
  });
  return recorded.outcome === "failed"
    ? recorded
    : { outcome: "ok", value: { ...recorded.value, moved, base: run.value.base } };
};

export const runVersionTwoPruneDebt = async (
  request: VersionTwoRecordInput &
    ProjectCommand & {
      readonly forfeiture: ForfeitureAssessment | undefined;
      readonly settingsText: SettingsText;
      readonly excludeEntriesEditor: ExcludeEntriesEditor;
    },
): Promise<Result<PrunedDebtRun, RunLoadFailure>> => {
  const created = createVersionTwoInputs(request);
  if (created.outcome === "failed") return created;
  const inputs = mapInputsToForfeiture({ inputs: created.value, requested: request });
  const configured = inputs.settings.runSettings;
  const planned = createPlannedAssessment({
    assessment: assessmentInEffect({ requested: request, configured: configured.assessment }),
    baseRequest: inputs.request,
    checks: inputs.settings.selection.selected,
  });
  if (planned.outcome === "failed") return planned;
  const run = await runOverCurrentProjection({
    stages: request.stages,
    projectCommand: request.projectCommand,
    inputs,
    plan: {
      assessment: planned.value,
      reportOutput: configured.reportOutput,
      measuring: "when-debt-held",
    },
  });
  if (run.outcome === "failed") {
    return run;
  }
  const pruned = recordFailureOf({
    recorded: pruneDebt({
      ports: {
        source: request.recordsSourceFor({ catalogue: run.value.catalogue }),
        store: request.recordsStoreOf({ repoRoot: request.repoRoot }),
        recordsEditor: request.recordsEditor,
      },
      report: run.value.report,
      touched: run.value.touched,
      baselined: run.value.report.judged === "counted-debt" ? run.value.report.baselined : [],
    }),
  });
  if (pruned.outcome === "failed") {
    return pruned;
  }
  const excludes = removeExcludeEntries({
    settingsText: request.settingsText,
    editor: request.excludeEntriesEditor,
    entries: run.value.report.stale.flatMap((stale) =>
      stale.kind === "exclude" ? [stale.exclude] : [],
    ),
  });
  return excludes.outcome === "failed"
    ? { outcome: "failed", error: createRunLoadFailure({ source: excludes.error }) }
    : {
        outcome: "ok",
        value: { ...pruned.value, excludes: excludes.value, base: run.value.base },
      };
};

export const runVersionTwoAuthorise = (
  request: VersionTwoRecordInput & {
    readonly intent: AuthoriseIntent;
    readonly authorising: AuthoriseRequest;
  },
): Result<AuthoriseOutcome, RunLoadFailure> => {
  const settled = readSettledCatalogue(request);
  if (settled.outcome === "failed") {
    return settled;
  }
  const { catalogue, settings } = settled.value;
  return recordFailureOf({
    recorded: authorise({
      ports: {
        catalogue,
        content: settings.content,
        source: request.recordsSourceFor({ catalogue }),
        store: request.recordsStoreOf({ repoRoot: request.repoRoot }),
        recordsFolder: request.recordsFolder,
        recordsReader: request.recordsReader,
        recordsEditor: request.recordsEditor,
      },
      intent: request.intent,
      request: request.authorising,
    }),
  });
};
