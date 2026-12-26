import type { RepoPath } from "../repository/repo-path-types.ts";
import type { MissingProjection, RunProjectionProblem } from "./run-report.ts";

export type ProjectionFailure =
  | { readonly kind: "file-unremovable"; readonly file: RepoPath; readonly detail: string }
  | {
      readonly kind: "projection-stale";
      readonly problem: RunProjectionProblem | MissingProjection;
      readonly projectCommand: string;
    };
