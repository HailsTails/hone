import type { CheckArguments } from "../../application/ports/command/command-arguments.ts";
import { createPlannedAssessment } from "../../application/run/planned-assessment.ts";
import {
  createVersionTwoInputs,
  type VersionTwoRun,
  type VersionTwoStages,
  runVersionTwo,
} from "../../application/run/version-two-run.ts";
import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { BaseRequest } from "../../domain/repository/base-request.ts";
import type { Result } from "../../domain/result.ts";
import { assessmentInEffect } from "../../domain/settings/assessment.ts";
import {
  type VersionTwoReportOutput,
  reportOutputInEffect,
} from "../../domain/settings/report-output.ts";

export type VersionTwoCheckInput = {
  readonly stages: VersionTwoStages;
  readonly base: BaseRequest;
  readonly arguments: Pick<CheckArguments<VersionTwoReportOutput>, "forfeiture" | "reportOutput">;
};

export const versionTwoCheckOf = async (
  request: VersionTwoCheckInput,
): Promise<Result<VersionTwoRun, RunLoadFailure>> => {
  const inputs = createVersionTwoInputs({ stages: request.stages, request: request.base });
  if (inputs.outcome === "failed") return inputs;
  const configured = inputs.value.settings.runSettings;
  const planned = createPlannedAssessment({
    assessment: assessmentInEffect({
      requested: request.arguments,
      configured: configured.assessment,
    }),
    baseRequest: request.base,
    base: inputs.value.base,
  });
  if (planned.outcome === "failed") return planned;
  return runVersionTwo({
    stages: request.stages,
    inputs: inputs.value,
    plan: {
      assessment: planned.value,
      reportOutput: reportOutputInEffect({
        requested: request.arguments.reportOutput,
        configured: configured.reportOutput,
      }),
      measuring: "when-debt-held",
    },
  });
};
