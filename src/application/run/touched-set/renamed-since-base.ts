import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Commit } from "../../../domain/repository/commit-types.ts";
import { createGitFailedAvailability } from "../../../domain/repository/git-failed-availability.ts";
import type { RenamedSinceBase } from "../../../domain/repository/renamed-path.ts";
import type { GitPort } from "../../ports/git-port.ts";

export const readRenamedSinceBase = (request: {
  readonly repoRoot: AbsolutePath;
  readonly since: Commit;
  readonly git: Pick<GitPort, "renamedSince">;
}): RenamedSinceBase => {
  const { repoRoot, since } = request;
  const renamed = request.git.renamedSince({ repoRoot, since });
  return renamed.outcome === "failed"
    ? {
        measured: "no",
        base: createGitFailedAvailability({ revision: since, failure: renamed.error }),
      }
    : { measured: "yes", renamed: renamed.value };
};
