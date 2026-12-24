import type { Result } from "../../../../domain/result.ts";
import type { SourceCase } from "../../../../domain/rule-set/rule-set-types.ts";
import type { RunnerFailure } from "../../../../domain/runner/runner-failure-types.ts";

export const refuseAlongsideCases = (request: {
  readonly cases: readonly SourceCase[];
}): Result<readonly SourceCase[], RunnerFailure> => {
  const alongside = request.cases.find(({ alongside: files }) => files !== undefined);
  return alongside === undefined
    ? { outcome: "ok", value: request.cases }
    : {
        outcome: "failed",
        error: { kind: "case-alongside-unsupported", caseName: alongside.name },
      };
};
