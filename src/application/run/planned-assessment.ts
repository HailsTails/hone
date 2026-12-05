import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { BaseRequest } from "../../domain/repository/base-request.ts";
import type { Result } from "../../domain/result.ts";
import type { Assessment, UnpinnedForfeitureAssessment } from "../../domain/settings/assessment.ts";
import type { NoNewFindingsScope } from "./touched-set/touched-scope.ts";

const FULL_COMMIT_SHA = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i;

export type PlannedAssessment = Assessment<UnpinnedForfeitureAssessment> | NoNewFindingsScope;

const NO_NEW_FINDINGS: Result<NoNewFindingsScope, never> = {
  outcome: "ok",
  value: { forfeiture: "no-new-findings" },
};

const LANDING_REVISION_REQUIRED: Result<never, RunLoadFailure> = {
  outcome: "failed",
  error: { context: "shared", failure: { kind: "landing-revision-required" } },
};

const createNoNewFindingsScope = (request: {
  readonly request: BaseRequest;
}): Result<NoNewFindingsScope, RunLoadFailure> => {
  const given = request.request;
  switch (given.kind) {
    case "target":
      return NO_NEW_FINDINGS;
    case "commit":
      return FULL_COMMIT_SHA.test(given.revision) ? NO_NEW_FINDINGS : LANDING_REVISION_REQUIRED;
    case "none":
      return LANDING_REVISION_REQUIRED;
  }
};

export const createPlannedAssessment = (request: {
  readonly assessment: Assessment;
  readonly request: BaseRequest;
}): Result<PlannedAssessment, RunLoadFailure> =>
  request.assessment.forfeiture === "no-new-findings"
    ? createNoNewFindingsScope(request)
    : { outcome: "ok", value: { forfeiture: request.assessment.forfeiture } };
