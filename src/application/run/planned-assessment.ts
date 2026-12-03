import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { Result } from "../../domain/result.ts";
import type { Assessment } from "../../domain/settings/assessment.ts";

const FULL_COMMIT_SHA = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i;

export const createPlannedAssessment = (request: {
  readonly assessment: Assessment;
  readonly baseRevision: string | undefined;
}): Result<Assessment, RunLoadFailure> => {
  const { assessment, baseRevision } = request;
  return assessment.forfeiture === "no-new-findings" &&
    (baseRevision === undefined || !FULL_COMMIT_SHA.test(baseRevision))
    ? {
        outcome: "failed",
        error: { context: "shared", failure: { kind: "landing-revision-required" } },
      }
    : { outcome: "ok", value: assessment };
};
