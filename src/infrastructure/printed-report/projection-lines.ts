import type { MissingProjection, RunProjectionProblem } from "../../domain/report/run-report.ts";
import { mapNotIncludedCauseToText, mapUnconfiguredCauseToText } from "./projection-cause-text.ts";

export type ProjectCommand = { readonly projectCommand: string };

const refreshStep = (request: ProjectCommand): string =>
  `run ${request.projectCommand} and commit every file it writes`;

export const projectionMissingLine = (
  request: ProjectCommand & { readonly unmeasured: MissingProjection },
): string => {
  const { engine } = request.unmeasured;
  return `${request.unmeasured.kind} ${engine.name} missing: ${request.unmeasured.file} is not written; ${refreshStep(request)}`;
};

type SliceProblem = Extract<RunProjectionProblem, { readonly scope: "slice" }>;

const mapSliceProblemToReason = (
  request: ProjectCommand & { readonly problem: SliceProblem },
): string => {
  switch (request.problem.state) {
    case "out-of-date":
      return `that slice differs from what hone project writes now; ${refreshStep(request)}`;
    case "missing":
      return `that slice is not written; ${refreshStep(request)}`;
    case "not-included":
      return mapNotIncludedCauseToText(request.problem);
    case "unconfigured":
      return mapUnconfiguredCauseToText({
        ...request.problem,
        projectCommand: request.projectCommand,
      });
  }
};

export const projectionProblemLine = (
  request: ProjectCommand & { readonly problem: RunProjectionProblem },
): string => {
  const { problem } = request;
  switch (problem.scope) {
    case "projection":
      return `${problem.engine.name} ${problem.state}: ${problem.file} differs from what hone project writes now; ${refreshStep(request)}`;
    case "file":
      return `${problem.engine.name} left-over ${problem.file}: hone project no longer writes this file for the selected projection kind; run ${request.projectCommand} to remove it`;
    case "slice":
      return `${problem.engine.name} ${problem.state} ${problem.file}: ${mapSliceProblemToReason({ ...request, problem })}`;
  }
};
