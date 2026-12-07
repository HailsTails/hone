import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { BaseRevisionAvailability } from "../../../domain/repository/base-revision-availability.ts";
import type { Commit } from "../../../domain/repository/commit-types.ts";
import { createGitFailedAvailability } from "../../../domain/repository/git-failed-availability.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { GitPort } from "../../ports/git-port.ts";

export type DiffSinceCommit =
  | { readonly measured: "yes"; readonly paths: ReadonlySet<RepoPath> }
  | { readonly measured: "no"; readonly base: BaseRevisionAvailability };

export const readDiffSinceCommit = (request: {
  readonly repoRoot: AbsolutePath;
  readonly since: Commit;
  readonly git: Pick<GitPort, "changedSince">;
}): DiffSinceCommit => {
  const changed = request.git.changedSince({ repoRoot: request.repoRoot, since: request.since });
  return changed.outcome === "failed"
    ? {
        measured: "no",
        base: createGitFailedAvailability({ revision: request.since, failure: changed.error }),
      }
    : { measured: "yes", paths: new Set(changed.value) };
};
