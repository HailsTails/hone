import type { NamedGovernedRun } from "../../domain/finding/governance.ts";
import {
  createCheckEngines,
  createRuleContent,
  type RuleContent,
  type CheckEngines,
} from "../../domain/language-layer/rule-content.ts";
import type { SymptomCatalogue } from "../../domain/language-layer/symptom-catalogue.ts";
import {
  answerCountedFindings,
  answerFindings,
  type FindingAssessment,
} from "../../domain/records/answering/answering.ts";
import type { RecordsReading } from "../../domain/records/hone-records/hone-record.ts";
import type { RecordRepointing } from "../../domain/records/hone-records/records-edit.ts";
import { recordsAtMovedPathsOf } from "../../domain/records/hone-records/records-following-renames.ts";
import { createRunFailure } from "../../domain/report/run-failure.ts";
import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { RunReport } from "../../domain/report/run-report.ts";
import { createChangedPaths } from "../../domain/repository/changed-paths.ts";
import type { CheckedTree, CheckedTreeReading } from "../../domain/repository/checked-tree.ts";
import type { RenamedPaths, RenamedSinceBase } from "../../domain/repository/renamed-path.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { TouchedSet } from "../../domain/repository/touched-set.ts";
import type { Result } from "../../domain/result.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import type { ProjectionEntry } from "../../domain/runner/checks-run-report.ts";
import type { Assessment } from "../../domain/settings/assessment.ts";
import type { VersionTwoReportOutput } from "../../domain/settings/report-output.ts";
import type { EngineCheck, NamedEngineRun } from "../ports/engine/engine-run.ts";
import { readingFollowingRenames } from "../records/read-hone-records.ts";
import { mapChecksToEngineChecks } from "./engines/engine-checks.ts";
import type { NamedEnginesRequest } from "./engines/named-engines-run.ts";
import { namedRunReportOf } from "./run-report-of.ts";
import {
  catalogueWithExternalChecks,
  type NamedSettingsReading,
} from "./settings/read-settings.ts";
import type { TouchedMeasuring, TouchedScope } from "./touched-set/touched-set-of.ts";

export type VersionTwoRun = {
  readonly report: RunReport;
  readonly catalogue: SymptomCatalogue;
  readonly content: RuleContent & CheckEngines;
  readonly touched: TouchedSet;
  readonly changed: ReadonlySet<RepoPath>;
  readonly output: VersionTwoReportOutput;
  readonly runs: readonly NamedGovernedRun[];
  readonly moved: readonly RecordRepointing[];
};

export type EngineStageRequest = {
  readonly settings: NamedEnginesRequest["settings"];
  readonly records: Pick<RecordsReading, "records">;
  readonly tree: CheckedTree;
  readonly checks: readonly EngineCheck[];
};

export type VersionTwoStages = {
  readonly catalogue: () => Result<SymptomCatalogue, RunLoadFailure>;
  readonly settings: (request: {
    readonly catalogue: SymptomCatalogue;
  }) => Result<NamedSettingsReading, RunLoadFailure>;
  readonly records: (request: {
    readonly catalogue: SymptomCatalogue;
  }) => Result<RecordsReading, RunLoadFailure>;
  readonly tree: (request: {
    readonly settings: NamedSettingsReading;
  }) => Result<CheckedTreeReading, RunLoadFailure>;
  readonly engines: (
    request: EngineStageRequest,
  ) => Promise<Result<readonly NamedEngineRun[], RunLoadFailure>>;
  readonly projections: (
    request: EngineStageRequest,
  ) => Promise<Result<readonly ProjectionEntry[], RunLoadFailure>>;
  readonly renamed: () => RenamedSinceBase;
  readonly touched: (request: {
    readonly scope: TouchedScope;
    readonly records: RecordsReading;
    readonly renamed: RenamedSinceBase;
  }) => TouchedSet;
};

export type VersionTwoPlan = {
  readonly assessment: Assessment;
  readonly reportOutput: VersionTwoReportOutput;
  readonly measuring: TouchedMeasuring;
};

const selectForfeiture = (
  request: VersionTwoPlan,
): {
  readonly scope: TouchedScope;
  readonly answer: FindingAssessment;
} => {
  const { measuring } = request;
  switch (request.assessment.forfeiture) {
    case "this-run":
      return { scope: { baseScope: "merge-base", measuring }, answer: answerFindings };
    case "elsewhere":
      return { scope: { baseScope: "elsewhere" }, answer: answerFindings };
    case "no-new-findings":
      return { scope: { baseScope: "pinned-ancestor" }, answer: answerCountedFindings };
  }
};

type ReadStageInputs = {
  readonly catalogue: SymptomCatalogue;
  readonly settings: NamedSettingsReading;
  readonly records: RecordsReading;
};

type Inputs = Omit<EngineStageRequest, "tree" | keyof ReadStageInputs> &
  ReadStageInputs & { readonly content: RuleContent & CheckEngines };

export const settledCatalogueOf = (request: {
  readonly stages: Pick<VersionTwoStages, "catalogue" | "settings">;
}): Result<Pick<Inputs, "catalogue" | "settings">, RunLoadFailure> => {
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
          catalogue: catalogueWithExternalChecks({
            catalogue: catalogue.value,
            settings: settings.value,
          }),
          settings: settings.value,
        },
      };
};

export const versionTwoInputsOf = (request: {
  readonly stages: VersionTwoStages;
}): Result<Inputs, RunLoadFailure> => {
  const settled = settledCatalogueOf(request);
  if (settled.outcome === "failed") {
    return settled;
  }
  const records = request.stages.records({ catalogue: settled.value.catalogue });
  if (records.outcome === "failed") {
    return records;
  }
  const { catalogue } = settled.value;
  const content = {
    ...createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] }),
    ...createCheckEngines({ catalogues: [catalogue] }),
  };
  const checks = mapChecksToEngineChecks({ checks: catalogue.checks, content });
  return checks.outcome === "failed"
    ? { outcome: "failed", error: { context: "shared", failure: checks.error } }
    : {
        outcome: "ok",
        value: { ...settled.value, records: records.value, content, checks: checks.value },
      };
};

type MeasuredEngines = Inputs & {
  readonly tree: CheckedTree;
  readonly unmatchedExcludes: readonly RepoPath[];
  readonly runs: readonly NamedEngineRun[];
};

export const measureEngines = async (request: {
  readonly stages: Pick<VersionTwoStages, "tree" | "engines">;
  readonly inputs: Inputs;
}): Promise<Result<MeasuredEngines, RunLoadFailure>> => {
  const { catalogue, content, ...stageInputs } = request.inputs;
  const tree = request.stages.tree({ settings: stageInputs.settings });
  if (tree.outcome === "failed") {
    return tree;
  }
  const measuring: EngineStageRequest = {
    ...stageInputs,
    tree: tree.value.tree,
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
          catalogue,
          content,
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
}): RecordsAfterRenames => {
  const { records } = request;
  const renamed = request.stages.renamed();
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
  });
  const renamedPaths: RenamedPaths = renamed.measured === "yes" ? renamed.renamed : new Map();
  const changed = createChangedPaths({ touched, renamed: renamedPaths });
  return { moved, followed, touched, changed, renamed: renamedPaths };
};

export const versionTwoRunOver = async (request: {
  readonly stages: VersionTwoStages;
  readonly inputs: Inputs;
  readonly plan: VersionTwoPlan;
}): Promise<Result<VersionTwoRun, RunLoadFailure>> => {
  const measured = await measureEngines(request);
  if (measured.outcome === "failed") {
    return measured;
  }
  const { catalogue, settings, records, content, tree, unmatchedExcludes, runs } = measured.value;
  const { scope, answer } = selectForfeiture(request.plan);
  const { moved, followed, touched, changed, renamed } = createRecordsAfterRenames({
    stages: request.stages,
    scope,
    records,
  });
  const report = namedRunReportOf({
    catalogue,
    content,
    selection: settings.selection,
    excluded: settings.selection.excluded,
    notes: settings.notes,
    records: followed,
    touched,
    changed,
    renamed,
    runs,
    tracked: tree.tracked,
    unmatchedExcludes,
    available: settings.available,
    answer,
  });
  if (report.outcome === "failed") {
    return {
      outcome: "failed",
      error: createRunFailure({ source: report.error }),
    };
  }
  return {
    outcome: "ok",
    value: {
      report: report.value,
      catalogue,
      content,
      touched,
      changed,
      runs,
      moved,
      output: request.plan.reportOutput,
    },
  };
};
