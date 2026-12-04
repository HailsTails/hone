import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { BaseRequest } from "../../domain/repository/base-request.ts";
import type { ResolvedBase } from "../../domain/repository/resolved-base.ts";
import type { Result } from "../../domain/result.ts";
import type { Assessment, UnpinnedForfeitureAssessment } from "../../domain/settings/assessment.ts";
import type { LandingVerification, NoNewFindingsScope } from "./touched-set/touched-scope.ts";

const FULL_COMMIT_SHA = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i;

export type PlannedAssessment = Assessment<UnpinnedForfeitureAssessment> | NoNewFindingsScope;

const LANDING_REVISION_REQUIRED: Result<never, RunLoadFailure> = {
  outcome: "failed",
  error: { context: "shared", failure: { kind: "landing-revision-required" } },
};

const createLandingVerification = (request: {
  readonly revision: string;
  readonly base: ResolvedBase;
}): LandingVerification => {
  if (request.base.measured === "no") return { kind: "unmeasured" };
  return request.base.provenance === "outside-history"
    ? { kind: "unverified", revision: request.revision }
    : { kind: "verified" };
};

const createNoNewFindingsScope = (request: {
  readonly request: BaseRequest;
  readonly base: ResolvedBase;
}): Result<NoNewFindingsScope, RunLoadFailure> => {
  const given = request.request;
  switch (given.kind) {
    case "target":
      return {
        outcome: "ok",
        value: {
          forfeiture: "no-new-findings",
          landing: createLandingVerification({ revision: given.target, base: request.base }),
        },
      };
    case "commit":
      return FULL_COMMIT_SHA.test(given.revision)
        ? {
            outcome: "ok",
            value: {
              forfeiture: "no-new-findings",
              landing: createLandingVerification({ revision: given.revision, base: request.base }),
            },
          }
        : LANDING_REVISION_REQUIRED;
    case "none":
      return LANDING_REVISION_REQUIRED;
  }
};

export const createPlannedAssessment = (request: {
  readonly assessment: Assessment;
  readonly request: BaseRequest;
  readonly base: ResolvedBase;
}): Result<PlannedAssessment, RunLoadFailure> =>
  request.assessment.forfeiture === "no-new-findings"
    ? createNoNewFindingsScope(request)
    : { outcome: "ok", value: { forfeiture: request.assessment.forfeiture } };
