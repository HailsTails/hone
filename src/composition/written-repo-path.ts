import type { LoadFailure } from "../domain/report/load-failure.ts";
import type { StaticRepoPath } from "../domain/repository/repo-path-of.ts";
import type { RepoPath } from "../domain/repository/repo-path-types.ts";
import { NOT_A_REPO_PATH, createRepoPath } from "../domain/repository/repo-path.ts";
import { createRepoPathsRefusalDetail } from "../domain/repository/repo-paths-refusal.ts";
import { createRepoPaths, type RepoPaths } from "../domain/repository/repo-paths.ts";
import type { Result } from "../domain/result.ts";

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

export const createWrittenRepoPaths = <Name extends string>(
  texts: Readonly<Record<Name, string>>,
): Result<RepoPaths<Name>, WrittenRepoPathRefused> => {
  const paths = createRepoPaths(texts);
  return paths.outcome === "ok"
    ? paths
    : {
        outcome: "failed",
        error: {
          kind: "unexpected-error",
          detail: createRepoPathsRefusalDetail({ invalidPaths: paths.error }),
        },
      };
};
