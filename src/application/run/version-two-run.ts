import type { NamedGovernedRun } from "../../domain/finding/governance.ts";
import {
  createCheckEngines,
  mapChecksToHeldChecks,
  createRuleContent,
  type CheckEngines,
  type HeldCheck,
  type RuleContent,
} from "../../domain/language-layer/rule-content.ts";
import type { SymptomCatalogue } from "../../domain/language-layer/symptom-catalogue.ts";
import {
  answerCountedFindings,
  answerFindingsCountedFor,
  answerFindings,
  type FindingAssessment,
} from "../../domain/records/answering/answering.ts";
import {
  createLandingPairs,
  type LandingEscape,
} from "../../domain/records/answering/landing-escapes.ts";
import type { RecordsReading } from "../../domain/records/hone-records/hone-record.ts";
import type { RecordRepointing } from "../../domain/records/hone-records/records-edit.ts";
import { recordsAtMovedPathsOf } from "../../domain/records/hone-records/records-following-renames.ts";
import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { RunReport } from "../../domain/report/run-report.ts";
import type { ResolutionRefusal } from "../../domain/repository/base-refusal.ts";
import {
  type BaseRequest,
  createEffectiveBaseRequest,
  type RequestedBase,
} from "../../domain/repository/base-request.ts";
import { createChangedPaths } from "../../domain/repository/changed-paths.ts";
import type { CheckedTree, CheckedTreeReading } from "../../domain/repository/checked-tree.ts";
import type { RenamedPaths, RenamedSinceBase } from "../../domain/repository/renamed-path.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { ResolvedBase } from "../../domain/repository/resolved-base.ts";
import type { TouchedSet } from "../../domain/repository/touched-set.ts";
import type { Result } from "../../domain/result.ts";
import type { ProjectionEntry } from "../../domain/runner/checks-run-report.ts";
import { type AssessmentRequest, mapChecksToForfeiture } from "../../domain/settings/assessment.ts";
import type { RuleSetCatalogue } from "../../domain/settings/check-choices.ts";
import type { VersionTwoReportOutput } from "../../domain/settings/report-output.ts";
import type { BaseReads } from "../ports/base-reads.ts";
import type { EngineCheck, NamedEngineRun } from "../ports/engine/engine-run.ts";
import { readingFollowingRenames } from "../records/read-hone-records.ts";
import { mapHeldChecksToEngineChecks } from "./engines/engine-checks.ts";
import type { NamedEnginesRequest } from "./engines/named-engines-run.ts";
import type { PlannedAssessment } from "./planned-assessment.ts";
import { createNamedRunReport, mapSettingsToReportSettings } from "./run-report-of.ts";
import {
  listRuleSetCatalogues,
  mapSettingsToCatalogue,
  type NamedSettingsReading,
} from "./settings/read-settings.ts";
import type { TouchedMeasuring, TouchedScope } from "./touched-set/touched-scope.ts";

export type VersionTwoRun = {
  readonly report: RunReport;
  readonly catalogue: SymptomCatalogue;
  readonly content: RuleContent;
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
  readonly records: Pick<RecordsReading, "records">;
  readonly tree: CheckedTree;
  readonly checks: readonly EngineCheck[];
  readonly readChangedFiles: BaseReads["changedFiles"];
};

export type ProjectionStageRequest = Omit<EngineStageRequest, "readChangedFiles">;

export type VersionTwoStages = {
  readonly catalogue: () => Result<SymptomCatalogue, RunLoadFailure>;
  readonly settings: (request: {
    readonly catalogue: SymptomCatalogue;
  }) => Result<NamedSettingsReading, RunLoadFailure>;
  readonly base: (request: {
    readonly request: BaseRequest;
  }) => Result<ResolvedBase, ResolutionRefusal>;
  readonly reads: (request: { readonly base: ResolvedBase }) => BaseReads;
  readonly records: (request: {
    readonly catalogue: SymptomCatalogue;
    readonly catalogues: readonly RuleSetCatalogue[];
    readonly recordsAtBase: BaseReads["records"];
  }) => Result<RecordsReading, RunLoadFailure>;
  readonly tree: (request: {
    readonly settings: NamedSettingsReading;
  }) => Result<CheckedTreeReading, RunLoadFailure>;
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
            : answerFindingsCountedFor({ counted: assessment.counted }),
      };
  }
};

type ReadStageInputs = {
  readonly catalogue: SymptomCatalogue;
  readonly settings: NamedSettingsReading;
  readonly request: BaseRequest;
  readonly base: ResolvedBase;
  readonly reads: BaseReads;
  readonly records: RecordsReading;
};

type Inputs = Omit<EngineStageRequest, "tree" | "readChangedFiles" | keyof ReadStageInputs> &
  ReadStageInputs & {
    readonly content: RuleContent;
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
}): Result<
  Pick<Inputs, "catalogue" | "settings"> & { readonly catalogues: readonly RuleSetCatalogue[] },
  RunLoadFailure
> => {
  const catalogue = request.stages.catalogue();
  if (catalogue.outcome === "failed") {
    return catalogue;
  }
  const settings = request.stages.settings({ catalogue: catalogue.value });
  return settings.outcome === "failed"
    ? settings
    : {
        outcome: "ok",
        value: {
          catalogue: mapSettingsToCatalogue({
            catalogue: catalogue.value,
            settings: settings.value,
          }),
          catalogues: listRuleSetCatalogues({
            catalogue: catalogue.value,
            settings: settings.value,
          }),
          settings: settings.value,
        },
      };
};

export const createVersionTwoInputs = (request: {
  readonly stages: Pick<VersionTwoStages, "catalogue" | "settings" | "base" | "reads" | "records">;
  readonly requested: RequestedBase;
}): Result<Inputs, RunLoadFailure> => {
  const settled = readSettledCatalogue(request);
  if (settled.outcome === "failed") {
    return settled;
  }
  const effective = createEffectiveBaseRequest({
    requested: request.requested,
    configuredTarget: settled.value.settings.target,
  });
  const base = request.stages.base({ request: effective });
  if (base.outcome === "failed") {
    return { outcome: "failed", error: { context: "change", failure: base.error } };
  }
  const reads = request.stages.reads({ base: base.value });
  const records = request.stages.records({
    catalogue: settled.value.catalogue,
    catalogues: settled.value.catalogues,
    recordsAtBase: reads.records,
  });
  if (records.outcome === "failed") {
    return records;
  }
  const { catalogues, ...settledInputs } = settled.value;
  const ruleContent = createRuleContent({ catalogues });
  const held = mapChecksToHeldChecks({
    content: ruleContent,
    checks: settledInputs.catalogue.checks,
  });
  if (held.outcome === "failed") {
    return { outcome: "failed", error: { context: "shared", failure: held.error } };
  }
  return {
    outcome: "ok",
    value: {
      ...settledInputs,
      request: effective,
      base: base.value,
      reads,
      records: records.value,
      content: ruleContent,
      engines: createCheckEngines({ catalogues: [{ checks: held.value }] }),
      checks: mapHeldChecksToEngineChecks({ checks: held.value }),
    },
  };
};

type MeasuredEngines = Inputs & {
  readonly tree: CheckedTree;
  readonly unmatchedExcludes: readonly RepoPath[];
  readonly nestedRepositories: readonly RepoPath[];
  readonly fixtureFiles: readonly RepoPath[];
  readonly runs: readonly NamedEngineRun[];
};

export const measureEngines = async (request: {
  readonly stages: Pick<VersionTwoStages, "tree" | "engines">;
  readonly inputs: Inputs;
}): Promise<Result<MeasuredEngines, RunLoadFailure>> => {
  const {
    catalogue,
    content,
    engines,
    request: baseRequest,
    base,
    reads,
    ...stageInputs
  } = request.inputs;
  const tree = request.stages.tree({ settings: stageInputs.settings });
  if (tree.outcome === "failed") {
    return tree;
  }
  const measuring: EngineStageRequest = {
    ...stageInputs,
    tree: tree.value.tree,
    readChangedFiles: reads.changedFiles,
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
          nestedRepositories: tree.value.nestedRepositories,
          fixtureFiles: tree.value.fixtureFiles,
          catalogue,
          content,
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
  readonly records: RecordsReading;
  readonly reads: BaseReads;
}): RecordsAfterRenames => {
  const { records, reads } = request;
  const renamed = request.stages.renamed({ renamedSinceBase: reads.renamed });
  const moved =
    renamed.measured === "yes" && records.base.measured !== "no"
      ? recordsAtMovedPathsOf({
          records: records.records,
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

export const runVersionTwo = async (request: {
  readonly stages: Omit<VersionTwoStages, "base" | "reads">;
  readonly inputs: Inputs;
  readonly plan: VersionTwoPlan;
}): Promise<Result<VersionTwoRun, RunLoadFailure>> => {
  const measured = await measureEngines(request);
  if (measured.outcome === "failed") {
    return measured;
  }
  const { catalogue, content, engines } = measured.value;
  const {
    settings,
    base,
    reads,
    records,
    tree,
    unmatchedExcludes,
    nestedRepositories,
    fixtureFiles,
    runs,
  } = measured.value;
  const { scope, answer } = selectForfeiture(request.plan);
  const after = createRecordsAfterRenames({ stages: request.stages, scope, records, reads });
  const { moved, followed, touched, changed, renamed } = after;
  const landing = await readLandingEscapes({ plan: request.plan, measured: measured.value, after });
  const report = createNamedRunReport({
    ...mapSettingsToReportSettings({ settings }),
    catalogue,
    content,
    engines,
    fixtureFiles,
    records: followed,
    touched,
    changed,
    renamed,
    runs,
    tracked: tree.tracked,
    unmatchedExcludes,
    nestedRepositories,
    answer,
    landing,
  });
  return {
    outcome: "ok",
    value: {
      report,
      catalogue,
      content,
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
