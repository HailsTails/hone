import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { ChangedFiles } from "../../../domain/repository/changed-files.ts";
import type { Commit } from "../../../domain/repository/commit-types.ts";
import { createGitFailedAvailability } from "../../../domain/repository/git-failed-availability.ts";
import type { GitPort } from "../../ports/git-port.ts";

export const readDiffSinceCommit = (request: {
  readonly repoRoot: AbsolutePath;
  readonly since: Commit;
  readonly git: Pick<GitPort, "changedSince">;
}): ChangedFiles => {
  const changed = request.git.changedSince({ repoRoot: request.repoRoot, since: request.since });
  return changed.outcome === "failed"
    ? {
        measured: "no",
        base: createGitFailedAvailability({ revision: request.since, failure: changed.error }),
      }
    : { measured: "yes", paths: new Set(changed.value) };
};
