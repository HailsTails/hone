import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { CurrentProjection } from "./projection.ts";

export type ProjectionStates = ReadonlyMap<RepoPath, CurrentProjection>;

export const readProjectionState = (request: {
  readonly states: ProjectionStates;
  readonly file: RepoPath;
}): Result<CurrentProjection, RunnerFailure> => {
  const current = request.states.get(request.file);
  return current === undefined
    ? {
        outcome: "failed",
        error: {
          kind: "tool-failed",
          detail: { kind: "projection-unread", file: request.file },
        },
      }
    : { outcome: "ok", value: current };
};
