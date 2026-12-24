import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import type { CheckedTreeReading } from "../../domain/repository/checked-tree.ts";
import { createUnmatchedExcludes, exclusionOf } from "../../domain/repository/exclusion.ts";
import {
  createUnmatchedFixtures,
  mapPathToFixturePlace,
} from "../../domain/repository/fixture-files.ts";
import type { GitFailure } from "../../domain/repository/git-failure.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { RepositoryFailure } from "../../domain/repository/repository-failure.ts";
import type { Result } from "../../domain/result.ts";
import { createNestedRepositories } from "../../domain/settings/nested-repositories.ts";
import { SETTINGS_FILE_NAME } from "../../domain/settings/settings-file.ts";
import type { FileTextPort } from "../ports/file-system/file-text-port.ts";
import type { GitPort } from "../ports/git-port.ts";
import type { PathPort } from "../ports/host/path-port.ts";

type TreeRequest = {
  readonly git: Pick<GitPort, "trackedPaths">;
  readonly fileText: Pick<FileTextPort, "exists">;
  readonly path: Pick<PathPort, "join">;
  readonly repoRoot: AbsolutePath;
  readonly excluded: readonly RepoPath[];
  readonly fixtures: readonly string[];
  readonly eslintConfigRoots: readonly RepoPath[];
  readonly settingsFile: RepoPath;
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

const createUncheckedPaths = (request: {
  readonly listed: readonly RepoPath[];
  readonly excluded: readonly RepoPath[];
  readonly nestedRepositories: readonly RepoPath[];
  readonly fixtures: readonly string[];
}): readonly RepoPath[] =>
  request.listed.filter(
    (trackedPath) =>
      exclusionOf({ path: trackedPath, excluded: request.excluded }) === "excluded" ||
      exclusionOf({ path: trackedPath, excluded: request.nestedRepositories }) === "excluded" ||
      mapPathToFixturePlace({ path: trackedPath, fixtures: request.fixtures }) === "fixture",
  );

const createUnlistedTree = (request: {
  readonly failure: GitFailure;
}): { readonly outcome: "failed"; readonly error: RepositoryFailure } => ({
  outcome: "failed",
  error: {
    kind: "git-failed",
    detail: request.failure,
  },
});

const createUntrackedRoot = (request: {
  readonly root: RepoPath;
  readonly settingsFile: RepoPath;
}): { readonly outcome: "failed"; readonly error: RepositoryFailure } => ({
  outcome: "failed",
  error: { kind: "config-root-untracked", ...request },
});

export const readCheckedTree = (
  request: TreeRequest,
): Result<CheckedTreeReading, RepositoryFailure> => {
  const listed = request.git.trackedPaths({ repoRoot: request.repoRoot });
  if (listed.outcome === "failed") {
    return createUnlistedTree({ failure: listed.error });
  }
  const included = listed.value.filter(
    (trackedPath) => exclusionOf({ path: trackedPath, excluded: request.excluded }) === "checked",
  );
  const nestedRepositories = createNestedRepositories({
    tracked: included,
    settingsFile: SETTINGS_FILE_NAME,
  });
  const present = included
    .filter(
      (trackedPath) =>
        exclusionOf({ path: trackedPath, excluded: nestedRepositories }) === "checked",
    )
    .filter((trackedPath) => presenceOf({ ...request, trackedPath }) === "present");
  const [tracked, fixtureFiles] = (["checked", "fixture"] as const).map((place) =>
    present.filter(
      (trackedPath) =>
        mapPathToFixturePlace({ path: trackedPath, fixtures: request.fixtures }) === place,
    ),
  );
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
            unchecked: createUncheckedPaths({
              listed: listed.value,
              excluded: request.excluded,
              nestedRepositories,
              fixtures: request.fixtures,
            }),
            declaredConfigRoots,
          },
          unmatchedExcludes: createUnmatchedExcludes({
            excluded: request.excluded,
            tracked: listed.value,
          }),
          unmatchedFixtures: createUnmatchedFixtures({
            fixtures: request.fixtures,
            files: listed.value,
          }),
          nestedRepositories,
          fixtureFiles,
        },
      }
    : createUntrackedRoot({ root: untracked, settingsFile: request.settingsFile });
};
