import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { GitFailure } from "../../../domain/repository/git-failure.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
export type FoundTreeFileText =
  | { readonly presence: "absent-from-tree" }
  | { readonly presence: "present-in-tree"; readonly text: string };

export type FoundTreeTextPort = {
  readonly readText: (request: {
    readonly repoRoot: AbsolutePath;
    readonly file: RepoPath;
  }) => Result<FoundTreeFileText, GitFailure>;
};
