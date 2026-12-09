import type { EngineCheck } from "../../../../application/ports/engine/engine-run.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import type { CheckNativeException } from "../../../../domain/runner/check-observations.ts";

export type LandingComment = {
  readonly text: string;
  readonly line: number;
  readonly column: number;
};

export type TypeLandingRequest = {
  readonly file: RepoPath;
  readonly text: string;
  readonly bindings: readonly CheckBinding[];
};

export type TypeLanding = {
  readonly comments: readonly LandingComment[];
  readonly exceptions: readonly CheckNativeException[];
};

export type LintLandingRequest = {
  readonly file: RepoPath;
  readonly comments: readonly LandingComment[];
  readonly bindings: readonly CheckBinding[];
  readonly checks: readonly EngineCheck[];
};
