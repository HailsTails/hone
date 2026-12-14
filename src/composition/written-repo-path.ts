import type { LoadFailure } from "../domain/report/load-failure.ts";
import type { StaticRepoPath } from "../domain/repository/repo-path-of.ts";
import type { RepoPath } from "../domain/repository/repo-path-types.ts";
import { NOT_A_REPO_PATH, createRepoPath, isRepoPath } from "../domain/repository/repo-path.ts";
import type { Result } from "../domain/result.ts";
import { listFailingValues } from "../domain/settings/every-value.ts";

export type WrittenRepoPathRefused = Extract<LoadFailure, { readonly kind: "unexpected-error" }>;

export const createWrittenRepoPath = <Text extends string>(
  text: StaticRepoPath<Text>,
): Result<RepoPath, WrittenRepoPathRefused> => {
  const path = createRepoPath(text);
  return path.outcome === "ok"
    ? path
    : {
        outcome: "failed",
        error: { kind: "unexpected-error", detail: `${text}: ${NOT_A_REPO_PATH}` },
      };
};

export const createWrittenRepoPathsRefused = (request: {
  readonly texts: Readonly<Record<string, string>>;
}): Result<never, WrittenRepoPathRefused> => ({
  outcome: "failed",
  error: {
    kind: "unexpected-error",
    detail: `${listFailingValues({ texts: request.texts, check: isRepoPath }).join(", ")}: ${NOT_A_REPO_PATH}`,
  },
});
