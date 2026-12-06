import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Commit } from "../../../domain/repository/commit-types.ts";
import { createGitFailedAvailability } from "../../../domain/repository/git-failed-availability.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import { SETTINGS_FILE_NAME } from "../../../domain/settings/settings-file.ts";
import type { BaseComparability } from "../../ports/base-reads.ts";
import type { GitPort } from "../../ports/git-port.ts";

export const readBaseComparability = (request: {
  readonly repoRoot: AbsolutePath;
  readonly commit: Commit;
  readonly git: Pick<GitPort, "textInBase">;
}): BaseComparability => {
  const { repoRoot, commit } = request;
  const settings = request.git.textInBase({
    repoRoot,
    commit,
    file: repoPathOf(SETTINGS_FILE_NAME),
  });
  if (settings.outcome === "failed") {
    return {
      comparable: "no",
      touched: {
        measured: "no",
        base: createGitFailedAvailability({ revision: commit, failure: settings.error }),
      },
    };
  }
  return settings.value.presence === "present-in-base"
    ? { comparable: "yes" }
    : { comparable: "no", touched: { measured: "later-change" } };
};
