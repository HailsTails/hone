import type { CheckArguments } from "../../application/ports/command/command-arguments.ts";
import { createPlannedAssessment } from "../../application/run/planned-assessment.ts";
import {
  createVersionTwoInputs,
  mapInputsToForfeiture,
  type VersionTwoRun,
  type VersionTwoStages,
  runVersionTwo,
} from "../../application/run/version-two-run.ts";
import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { RequestedBase } from "../../domain/repository/base-request.ts";
import type { Result } from "../../domain/result.ts";
import { assessmentInEffect } from "../../domain/settings/assessment.ts";
import {
  type VersionTwoReportOutput,
  reportOutputInEffect,
} from "../../domain/settings/report-output.ts";

export type VersionTwoCheckInput = {
  readonly stages: VersionTwoStages;
  readonly requested: RequestedBase;
  readonly arguments: Pick<
    CheckArguments<VersionTwoReportOutput>,
    "forfeiture" | "reportOutput" | "typedChecks"
  >;
};

export const runVersionTwoCheck = async (
  request: VersionTwoCheckInput,
): Promise<Result<VersionTwoRun, RunLoadFailure>> => {
  const created = createVersionTwoInputs(request);
  if (created.outcome === "failed") return created;
  const inputs = mapInputsToForfeiture({ inputs: created.value, requested: request.arguments });
  const configured = inputs.settings.runSettings;
  const planned = createPlannedAssessment({
    assessment: assessmentInEffect({
      requested: request.arguments,
      configured: configured.assessment,
    }),
    baseRequest: inputs.request,
    checks: inputs.settings.selection.selected,
  });
  if (planned.outcome === "failed") return planned;
  return runVersionTwo({
    stages: request.stages,
    inputs,
    plan: {
      assessment: planned.value,
      reportOutput: reportOutputInEffect({
        requested: request.arguments.reportOutput,
        configured: configured.reportOutput,
      }),
      measuring: "when-debt-held",
      typedChecks: request.arguments.typedChecks,
    },
  });
};
