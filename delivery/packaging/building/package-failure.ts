import type { Result } from "../../../src/domain/result.ts";

export const createPackageFailure = (request: {
  readonly label: string;
  readonly detail: string;
}): Result<never, string> => ({
  outcome: "failed",
  error: `FAIL: ${request.label}: ${request.detail}`,
});

export const createProblemsFailure = (request: {
  readonly label: string;
  readonly problems: readonly string[];
}): Result<null, string> =>
  request.problems.length === 0
    ? { outcome: "ok", value: null }
    : createPackageFailure({ label: request.label, detail: request.problems.join("; ") });
