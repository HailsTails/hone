import {
  type CheckForfeiture,
  createCheckCounting,
} from "../../domain/records/answering/counted-checks.ts";
import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { BaseRequest } from "../../domain/repository/base-request.ts";
import { isCommit } from "../../domain/repository/commit.ts";
import type { Result } from "../../domain/result.ts";
import type { Assessment, UnpinnedForfeitureAssessment } from "../../domain/settings/assessment.ts";
import type { NoNewFindingsScope } from "./touched-set/touched-scope.ts";

export type PlannedAssessment = Assessment<UnpinnedForfeitureAssessment> | NoNewFindingsScope;

const LANDING_REVISION_REQUIRED: Result<never, RunLoadFailure> = {
  outcome: "failed",
  error: { context: "shared", failure: { kind: "landing-revision-required" } },
};

const createNoNewFindingsScope = (request: {
  readonly baseRequest: BaseRequest;
  readonly scope: NoNewFindingsScope;
}): Result<NoNewFindingsScope, RunLoadFailure> => {
  const { baseRequest } = request;
  const planned: Result<NoNewFindingsScope, never> = { outcome: "ok", value: request.scope };
  switch (baseRequest.kind) {
    case "target":
    case "default-branch":
      return planned;
    case "commit":
      return isCommit(baseRequest.revision.toLowerCase()) ? planned : LANDING_REVISION_REQUIRED;
    case "none":
      return LANDING_REVISION_REQUIRED;
  }
};

export const createPlannedAssessment = (request: {
  readonly assessment: Assessment;
  readonly baseRequest: BaseRequest;
  readonly checks: readonly CheckForfeiture[];
}): Result<PlannedAssessment, RunLoadFailure> => {
  const { forfeiture } = request.assessment;
  if (forfeiture === "elsewhere") return { outcome: "ok", value: { forfeiture } };
  const counting = createCheckCounting({ forfeiture, checks: request.checks });
  switch (counting.counts) {
    case "none":
      return { outcome: "ok", value: { forfeiture: "this-run" } };
    case "every-check":
      return createNoNewFindingsScope({ ...request, scope: { forfeiture: "no-new-findings" } });
    case "some-checks":
      return createNoNewFindingsScope({
        ...request,
        scope: { forfeiture: "no-new-findings", counted: counting.counted },
      });
  }
};
