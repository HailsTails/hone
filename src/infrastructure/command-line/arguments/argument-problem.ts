import type { CommandLineFailure } from "../../../domain/command-line/command-line-failure.ts";
import type { ArgumentProblem } from "../../../domain/report/argument-problem.ts";

export const argumentsInvalid = (request: {
  readonly problem: ArgumentProblem;
}): { readonly outcome: "failed"; readonly error: CommandLineFailure } => ({
  outcome: "failed",
  error: { kind: "arguments-invalid", problem: request.problem },
});
