import type { NamedGovernedRun } from "../../domain/finding/governance.ts";
import { createHeldRead } from "../../domain/held-read.ts";
import {
  createCheckEngines,
  mapChecksToHeldChecks,
  type CheckEngines,
  type HeldCheck,
} from "../../domain/language-layer/rule-content.ts";
import type { Check } from "../../domain/language-layer/symptom-catalogue.ts";
import { answeredFilesOf } from "../../domain/records/answering/answered-files.ts";
import {
  answerCountedFindings,
  createCountedChecksAnswerer,
  answerFindings,
  type FindingAssessment,
} from "../../domain/records/answering/answering.ts";
import { createLandingPairs } from "../../domain/records/answering/landing-escapes.ts";
import type { RecordsReading } from "../../domain/records/hone-records/hone-record.ts";
import type { RecordRepointing } from "../../domain/records/hone-records/records-edit.ts";
import { recordsAtMovedPathsOf } from "../../domain/records/hone-records/records-following-renames.ts";
import { listRecordsFollowingRenames } from "../../domain/records/measurement/records-on-vendored-edits.ts";
import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { FileNotInGit, RunReport } from "../../domain/report/run-report.ts";
import type { ResolutionRefusal } from "../../domain/repository/base-refusal.ts";
import {
  type BaseRequest,
  createEffectiveBaseRequest,
  type RequestedBase,
} from "../../domain/repository/base-request.ts";
import { createChangedPaths } from "../../domain/repository/changed-paths.ts";
import type { CheckedTree, CheckedTreeReading } from "../../domain/repository/checked-tree.ts";
import type { UnmatchedFixture } from "../../domain/repository/fixture-files.ts";
import type { RenamedPaths, RenamedSinceBase } from "../../domain/repository/renamed-path.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { ResolvedBase } from "../../domain/repository/resolved-base.ts";
import type { TouchedSet } from "../../domain/repository/touched-set.ts";
import type { VendoredChanges } from "../../domain/repository/vendored-changes.ts";
import type { Result } from "../../domain/result.ts";
import type { AnsweredFile, ProjectionEntry } from "../../domain/runner/checks-run-report.ts";
import type { LandingEscape } from "../../domain/runner/landing-escape.ts";
import {
  type AssessingRun,
  type AssessmentRequest,
  mapChecksToForfeiture,
} from "../../domain/settings/assessment.ts";
import type { VersionTwoReportOutput } from "../../domain/settings/report-output.ts";
import type { BaseReads } from "../ports/base-reads.ts";
import type { EngineCheck, NamedEngineRun } from "../ports/engine/engine-run.ts";
import type { RecordsContent } from "../ports/records/records-reader.ts";
import { readingFollowingRenames } from "../records/read-hone-records.ts";
import { mapHeldChecksToEngineChecks } from "./engines/engine-checks.ts";
import { createVendoredEdits } from "./engines/engine-states.ts";
import type { NamedEnginesRequest } from "./engines/named-engines-run.ts";
import type { PlannedAssessment } from "./planned-assessment.ts";
import { createNamedRunReport, mapSettingsToReportSettings } from "./run-report-of.ts";
import type { NamedSettingsReading } from "./settings/read-settings.ts";
import type { ToolRuleContent } from "./tool-catalogue.ts";
import type { TouchedMeasuring, TouchedScope } from "./touched-set/touched-scope.ts";

export type VersionTwoRun = {
  readonly report: RunReport;
  readonly content: NamedSettingsReading["content"];
  readonly engines: CheckEngines<HeldCheck>;
  readonly touched: TouchedSet;
  readonly changed: ReadonlySet<RepoPath>;
  readonly output: VersionTwoReportOutput;
  readonly runs: readonly NamedGovernedRun[];
  readonly moved: readonly RecordRepointing[];
  readonly records: RecordsReading["records"];
  readonly request: BaseRequest;
  readonly base: ResolvedBase;
};

export type EngineStageRequest = {
  readonly settings: NamedEnginesRequest["settings"];
  readonly answered: readonly AnsweredFile[];
  readonly tree: CheckedTree;
  readonly checks: readonly EngineCheck[];
  readonly readChangedFiles: BaseReads["changedFiles"];
  readonly readVendoredChanges: () => VendoredChanges;
  readonly typedChecks?: AssessingRun | undefined;
};

export type ProjectionStageRequest = Omit<
  EngineStageRequest,
  "readChangedFiles" | "readVendoredChanges" | "typedChecks"
>;

export type VersionTwoStages = {
  readonly catalogue: () => Result<ToolRuleContent, RunLoadFailure>;
  readonly settings: (request: {
    readonly ruleContent: ToolRuleContent;
  }) => Result<NamedSettingsReading, RunLoadFailure>;
  readonly base: (request: {
    readonly request: BaseRequest;
  }) => Result<ResolvedBase, ResolutionRefusal>;
  readonly reads: (request: { readonly base: ResolvedBase }) => BaseReads;
  readonly records: (request: {
    readonly content: RecordsContent<Check>;
    readonly recordsAtBase: BaseReads["records"];
  }) => Result<RecordsReading, RunLoadFailure>;
  readonly tree: (request: {
    readonly settings: NamedSettingsReading;
  }) => Result<CheckedTreeReading, RunLoadFailure>;
  readonly notInGit: (request: {
    readonly settings: NamedSettingsReading;
    readonly nestedRepositories: readonly RepoPath[];
    readonly projectionOutputs: readonly RepoPath[];
  }) => readonly FileNotInGit[];
  readonly engines: (
    request: EngineStageRequest,
  ) => Promise<Result<readonly NamedEngineRun[], RunLoadFailure>>;
  readonly projections: (
    request: ProjectionStageRequest,
  ) => Promise<Result<readonly ProjectionEntry[], RunLoadFailure>>;
  readonly renamed: (request: {
    readonly renamedSinceBase: BaseReads["renamed"];
  }) => RenamedSinceBase;
  readonly touched: (request: {
    readonly scope: TouchedScope;
    readonly records: RecordsReading;
    readonly renamed: RenamedSinceBase;
    readonly changes: BaseReads["changes"];
    readonly comparability: BaseReads["comparability"];
  }) => TouchedSet;
};

export type VersionTwoPlan = {
  readonly assessment: PlannedAssessment;
  readonly reportOutput: VersionTwoReportOutput;
  readonly measuring: TouchedMeasuring;
  readonly typedChecks: AssessingRun | undefined;
};

type SelectedForfeiture = {
  readonly scope: TouchedScope;
  readonly answer: FindingAssessment;
};

const selectForfeiture = (plan: VersionTwoPlan): SelectedForfeiture => {
  const { measuring, assessment } = plan;
  switch (assessment.forfeiture) {
    case "this-run":
      return { scope: { forfeiture: "this-run", measuring }, answer: answerFindings };
    case "elsewhere":
      return { scope: { forfeiture: "elsewhere" }, answer: answerFindings };
    case "no-new-findings":
      return {
        scope: assessment,
        answer:
          assessment.counted === undefined
            ? answerCountedFindings
            : createCountedChecksAnswerer({ counted: assessment.counted }),
      };
  }
};

type ReadStageInputs = {
  readonly settings: NamedSettingsReading;
  readonly request: BaseRequest;
  readonly base: ResolvedBase;
  readonly reads: BaseReads;
  readonly records: RecordsReading;
};

type Inputs = Omit<
  EngineStageRequest,
  | "answered"
  | "tree"
  | "readChangedFiles"
  | "readVendoredChanges"
  | "typedChecks"
  | keyof ReadStageInputs
> &
  ReadStageInputs & {
    readonly engines: CheckEngines<HeldCheck>;
  };

export const mapInputsToForfeiture = (request: {
  readonly inputs: Inputs;
  readonly requested: AssessmentRequest;
}): Inputs => {
  const { settings } = request.inputs;
  return {
    ...request.inputs,
    settings: {
      ...settings,
      selection: {
        ...settings.selection,
        selected: mapChecksToForfeiture({
          requested: request.requested,
          checks: settings.selection.selected,
        }),
      },
    },
  };
};

export const readSettledCatalogue = (request: {
  readonly stages: Pick<VersionTwoStages, "catalogue" | "settings">;
}): Result<NamedSettingsReading, RunLoadFailure> => {
  const ruleContent = request.stages.catalogue();
  return ruleContent.outcome === "failed"
    ? ruleContent
    : request.stages.settings({ ruleContent: ruleContent.value });
};

export const createVersionTwoInputs = (request: {
  readonly stages: Pick<VersionTwoStages, "catalogue" | "settings" | "base" | "reads" | "records">;
  readonly requested: RequestedBase;
}): Result<Inputs, RunLoadFailure> => {
  const settings = readSettledCatalogue(request);
  if (settings.outcome === "failed") {
    return settings;
  }
  const { content } = settings.value;
  const effective = createEffectiveBaseRequest({
    requested: request.requested,
    configuredTarget: settings.value.target,
  });
  const base = request.stages.base({ request: effective });
  if (base.outcome === "failed") {
    return { outcome: "failed", error: { context: "change", failure: base.error } };
  }
  const reads = request.stages.reads({ base: base.value });
  const records = request.stages.records({ content, recordsAtBase: reads.records });
  if (records.outcome === "failed") {
    return records;
  }
  const held = mapChecksToHeldChecks({ content, checks: content.checks });
  if (held.outcome === "failed") {
    return { outcome: "failed", error: { context: "catalogue", failure: held.error } };
  }
  return {
    outcome: "ok",
    value: {
      settings: settings.value,
      request: effective,
      base: base.value,
      reads,
      records: records.value,
      engines: createCheckEngines({ catalogues: [{ checks: held.value }] }),
      checks: mapHeldChecksToEngineChecks({ checks: held.value }),
    },
  };
};

type MeasuredEngines = Inputs & {
  readonly tree: CheckedTree;
  readonly unmatchedExcludes: readonly RepoPath[];
  readonly unmatchedFixtures: readonly UnmatchedFixture[];
  readonly nestedRepositories: readonly RepoPath[];
  readonly fixtureFiles: readonly RepoPath[];
  readonly vendoredFiles: readonly RepoPath[];
  readonly readVendoredChanges: () => VendoredChanges;
  readonly runs: readonly NamedEngineRun[];
};

export const measureEngines = async (request: {
  readonly stages: Pick<VersionTwoStages, "tree" | "engines">;
  readonly inputs: Inputs;
  readonly plan?: Pick<VersionTwoPlan, "typedChecks">;
}): Promise<Result<MeasuredEngines, RunLoadFailure>> => {
  const { engines, request: baseRequest, base, reads, ...stageInputs } = request.inputs;
  const tree = request.stages.tree({ settings: stageInputs.settings });
  if (tree.outcome === "failed") {
    return tree;
  }
  const { selection, conventions } = stageInputs.settings;
  const readVendoredChanges = createHeldRead({
    read: () =>
      reads.vendoredChanges({
        vendored: conventions.vendored,
        excluded: [...selection.excluded, ...tree.value.nestedRepositories],
      }),
  });
  const measuring: EngineStageRequest = {
    settings: stageInputs.settings,
    checks: stageInputs.checks,
    answered: answeredFilesOf({ records: stageInputs.records.records }),
    tree: tree.value.tree,
    readChangedFiles: reads.changedFiles,
    readVendoredChanges,
    typedChecks: request.plan?.typedChecks,
  };
  const runs = await request.stages.engines(measuring);
  return runs.outcome === "failed"
    ? runs
    : {
        outcome: "ok",
        value: {
          ...stageInputs,
          tree: tree.value.tree,
          unmatchedExcludes: tree.value.unmatchedExcludes,
          unmatchedFixtures: tree.value.unmatchedFixtures,
          nestedRepositories: tree.value.nestedRepositories,
          fixtureFiles: tree.value.fixtureFiles,
          vendoredFiles: tree.value.vendoredFiles,
          readVendoredChanges,
          engines,
          request: baseRequest,
          base,
          reads,
          runs: runs.value,
        },
      };
};

type RecordsAfterRenames = {
  readonly moved: readonly RecordRepointing[];
  readonly followed: RecordsReading;
  readonly touched: TouchedSet;
  readonly changed: ReadonlySet<RepoPath>;
  readonly renamed: RenamedPaths;
};

const createRecordsAfterRenames = (request: {
  readonly stages: Pick<VersionTwoStages, "renamed" | "touched">;
  readonly scope: TouchedScope;
  readonly measured: MeasuredEngines;
}): RecordsAfterRenames => {
  const { records, reads, engines, settings, readVendoredChanges } = request.measured;
  const renamed = request.stages.renamed({ renamedSinceBase: reads.renamed });
  const moved =
    renamed.measured === "yes" && records.base.measured !== "no"
      ? recordsAtMovedPathsOf({
          records: listRecordsFollowingRenames({
            records: records.records,
            checks: engines.checks,
            vendoredEdits: createVendoredEdits({
              selected: settings.selection.selected.map(({ binding }) => binding),
              readVendoredChanges,
            }),
          }),
          renamed: renamed.renamed,
          held: records.base.placements.map(({ record }) => record),
        })
      : [];
  const followed = readingFollowingRenames({ reading: records, renamed, moved });
  const touched = request.stages.touched({
    scope: request.scope,
    records: followed,
    renamed,
    changes: reads.changes,
    comparability: reads.comparability,
  });
  const renamedPaths: RenamedPaths = renamed.measured === "yes" ? renamed.renamed : new Map();
  const changed = createChangedPaths({ touched, renamed: renamedPaths });
  return { moved, followed, touched, changed, renamed: renamedPaths };
};

const readLandingEscapes = (request: {
  readonly plan: VersionTwoPlan;
  readonly measured: MeasuredEngines;
  readonly after: RecordsAfterRenames;
}): Promise<readonly LandingEscape[]> => {
  const { plan, measured, after } = request;
  if (
    plan.assessment.forfeiture !== "no-new-findings" ||
    after.touched.measured !== "pinned-ancestor"
  ) {
    return Promise.resolve([]);
  }
  return measured.reads.landing({
    pairs: createLandingPairs({
      records: after.followed.records,
      changed: after.changed,
      renamed: after.renamed,
    }),
    bindings: measured.settings.selection.selected.map(({ binding }) => binding),
    checks: measured.checks,
  });
};

const createAssessedReport = (request: {
  readonly measured: MeasuredEngines;
  readonly after: RecordsAfterRenames;
  readonly answer: FindingAssessment;
  readonly landing: readonly LandingEscape[];
  readonly notInGit: readonly FileNotInGit[];
  readonly typedChecks: VersionTwoPlan["typedChecks"];
}): RunReport => {
  const { measured, after } = request;
  return createNamedRunReport({
    ...mapSettingsToReportSettings({ settings: measured.settings }),
    content: measured.settings.content,
    engines: measured.engines,
    fixtureFiles: measured.fixtureFiles,
    vendoredFiles: measured.vendoredFiles,
    notInGit: request.notInGit,
    records: after.followed,
    touched: after.touched,
    changed: after.changed,
    renamed: after.renamed,
    runs: measured.runs,
    tracked: measured.tree.tracked,
    unmatchedExcludes: measured.unmatchedExcludes,
    unmatchedFixtures: measured.unmatchedFixtures,
    nestedRepositories: measured.nestedRepositories,
    answer: request.answer,
    landing: request.landing,
    typedChecks: request.typedChecks,
    readVendoredChanges: measured.readVendoredChanges,
  });
};

export const runVersionTwo = async (request: {
  readonly stages: Omit<VersionTwoStages, "base" | "reads">;
  readonly inputs: Inputs;
  readonly plan: VersionTwoPlan;
}): Promise<Result<VersionTwoRun, RunLoadFailure>> => {
  const measured = await measureEngines(request);
  if (measured.outcome === "failed") {
    return measured;
  }
  const { engines, settings, base, runs } = measured.value;
  const { scope, answer } = selectForfeiture(request.plan);
  const after = createRecordsAfterRenames({
    stages: request.stages,
    scope,
    measured: measured.value,
  });
  const { moved, followed, touched, changed } = after;
  const landing = await readLandingEscapes({ plan: request.plan, measured: measured.value, after });
  const notInGit = request.stages.notInGit({
    settings,
    nestedRepositories: measured.value.nestedRepositories,
    projectionOutputs: runs.flatMap(({ comparedOutputs }) => comparedOutputs),
  });
  const report = createAssessedReport({
    measured: measured.value,
    after,
    answer,
    landing,
    notInGit,
    typedChecks: request.plan.typedChecks,
  });
  return {
    outcome: "ok",
    value: {
      report,
      content: settings.content,
      engines,
      touched,
      changed,
      runs,
      moved,
      records: followed.records,
      output: request.plan.reportOutput,
      request: measured.value.request,
      base,
    },
  };
};
