import type { ArgumentProblem } from "../../../domain/report/argument-problem.ts";
import type { LoadFailure } from "../../../domain/report/load-failure.ts";

export const argumentsInvalid = (request: {
  readonly problem: ArgumentProblem;
}): { readonly outcome: "failed"; readonly error: LoadFailure } => ({
  outcome: "failed",
  error: { kind: "arguments-invalid", problem: request.problem },
});
