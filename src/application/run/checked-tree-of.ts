import type { LoadFailure } from "../../domain/report/load-failure.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import type { CheckedTreeReading } from "../../domain/repository/checked-tree.ts";
import { createUnmatchedExcludes, exclusionOf } from "../../domain/repository/exclusion.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { Result } from "../../domain/result.ts";
import { createNestedRepositories } from "../../domain/settings/nested-repositories.ts";
import type { FileTextPort } from "../ports/file-system/file-text-port.ts";
import type { GitPort } from "../ports/git-port.ts";
import type { PathPort } from "../ports/host/path-port.ts";

export type TreeFailure = Extract<
  LoadFailure,
  { readonly kind: "git-failed" } | { readonly kind: "config-root-untracked" }
>;

type TreeRequest = {
  readonly git: Pick<GitPort, "trackedPaths">;
  readonly fileText: Pick<FileTextPort, "exists">;
  readonly path: Pick<PathPort, "join">;
  readonly repoRoot: AbsolutePath;
  readonly excluded: readonly RepoPath[];
  readonly eslintConfigRoots: readonly RepoPath[];
};

const presenceOf = (
  request: TreeRequest & { readonly trackedPath: RepoPath },
): "present" | "absent" =>
  request.fileText.exists({
    path: request.path.join({ segments: [request.repoRoot, request.trackedPath] }),
  });

const trackedFolderOf = (request: {
  readonly folder: RepoPath;
  readonly tracked: readonly RepoPath[];
}): "tracked" | "untracked" =>
  request.tracked.some((trackedPath) => trackedPath.startsWith(`${request.folder}/`))
    ? "tracked"
    : "untracked";

export const readCheckedTree = (request: TreeRequest): Result<CheckedTreeReading, TreeFailure> => {
  const listed = request.git.trackedPaths({ repoRoot: request.repoRoot });
  if (listed.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "git-failed", detail: `${listed.error.command}: ${listed.error.detail}` },
    };
  }
  const included = listed.value.filter(
    (trackedPath) => exclusionOf({ path: trackedPath, excluded: request.excluded }) === "checked",
  );
  const nestedRepositories = createNestedRepositories({ tracked: included });
  const tracked = included
    .filter(
      (trackedPath) =>
        exclusionOf({ path: trackedPath, excluded: nestedRepositories }) === "checked",
    )
    .filter((trackedPath) => presenceOf({ ...request, trackedPath }) === "present");
  const declaredConfigRoots = request.eslintConfigRoots.filter(
    (folder) => exclusionOf({ path: folder, excluded: nestedRepositories }) === "checked",
  );
  const untracked = declaredConfigRoots.find(
    (folder) => trackedFolderOf({ folder, tracked }) === "untracked",
  );
  return untracked === undefined
    ? {
        outcome: "ok",
        value: {
          tree: {
            tracked,
            unchecked: listed.value.filter(
              (trackedPath) =>
                exclusionOf({ path: trackedPath, excluded: request.excluded }) === "excluded" ||
                exclusionOf({ path: trackedPath, excluded: nestedRepositories }) === "excluded",
            ),
            declaredConfigRoots,
          },
          unmatchedExcludes: createUnmatchedExcludes({
            excluded: request.excluded,
            tracked: listed.value,
          }),
          nestedRepositories,
        },
      }
    : { outcome: "failed", error: { kind: "config-root-untracked", root: untracked } };
};
