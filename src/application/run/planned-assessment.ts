import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { BaseRequest } from "../../domain/repository/base-request.ts";
import { isCommit } from "../../domain/repository/commit.ts";
import type { ResolvedBase } from "../../domain/repository/resolved-base.ts";
import type { Result } from "../../domain/result.ts";
import type { Assessment, UnpinnedForfeitureAssessment } from "../../domain/settings/assessment.ts";
import type { LandingVerification, NoNewFindingsScope } from "./touched-set/touched-scope.ts";

export type PlannedAssessment = Assessment<UnpinnedForfeitureAssessment> | NoNewFindingsScope;

const LANDING_REVISION_REQUIRED: Result<never, RunLoadFailure> = {
  outcome: "failed",
  error: { context: "shared", failure: { kind: "landing-revision-required" } },
};

const createLandingVerification = (request: {
  readonly base: ResolvedBase;
}): LandingVerification => {
  const { base } = request;
  if (base.measured === "no") return { kind: "unmeasured" };
  return base.provenance === "outside-history"
    ? { kind: "outside-history", revision: base.recordsAt }
    : { kind: "verified" };
};

const createNoNewFindingsScope = (request: {
  readonly baseRequest: BaseRequest;
  readonly base: ResolvedBase;
}): Result<NoNewFindingsScope, RunLoadFailure> => {
  const { base, baseRequest } = request;
  switch (baseRequest.kind) {
    case "target":
    case "default-branch":
      return {
        outcome: "ok",
        value: { forfeiture: "no-new-findings", landing: createLandingVerification({ base }) },
      };
    case "commit":
      return isCommit(baseRequest.revision.toLowerCase())
        ? {
            outcome: "ok",
            value: { forfeiture: "no-new-findings", landing: createLandingVerification({ base }) },
          }
        : LANDING_REVISION_REQUIRED;
    case "none":
      return LANDING_REVISION_REQUIRED;
  }
};

export const createPlannedAssessment = (request: {
  readonly assessment: Assessment;
  readonly baseRequest: BaseRequest;
  readonly base: ResolvedBase;
}): Result<PlannedAssessment, RunLoadFailure> =>
  request.assessment.forfeiture === "no-new-findings"
    ? createNoNewFindingsScope(request)
    : { outcome: "ok", value: { forfeiture: request.assessment.forfeiture } };
