import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { BaseRequest } from "../../domain/repository/base-request.ts";
import { isCommit } from "../../domain/repository/commit.ts";
import type { Result } from "../../domain/result.ts";
import type { Assessment, UnpinnedForfeitureAssessment } from "../../domain/settings/assessment.ts";
import type { NoNewFindingsScope } from "./touched-set/touched-scope.ts";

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
  readonly baseRequest: BaseRequest;
}): Result<NoNewFindingsScope, RunLoadFailure> => {
  const { baseRequest } = request;
  switch (baseRequest.kind) {
    case "target":
    case "default-branch":
      return NO_NEW_FINDINGS;
    case "commit":
      return isCommit(baseRequest.revision.toLowerCase())
        ? NO_NEW_FINDINGS
        : LANDING_REVISION_REQUIRED;
    case "none":
      return LANDING_REVISION_REQUIRED;
  }
};

export const createPlannedAssessment = (request: {
  readonly assessment: Assessment;
  readonly baseRequest: BaseRequest;
}): Result<PlannedAssessment, RunLoadFailure> =>
  request.assessment.forfeiture === "no-new-findings"
    ? createNoNewFindingsScope(request)
    : { outcome: "ok", value: { forfeiture: request.assessment.forfeiture } };
