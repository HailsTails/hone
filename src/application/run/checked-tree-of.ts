import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import type { CheckedTreeReading } from "../../domain/repository/checked-tree.ts";
import {
  createUnmatchedExcludes,
  exclusionOf,
  mapNameToExclusion,
} from "../../domain/repository/exclusion.ts";
import {
  createUnmatchedFixtures,
  type FixturePlace,
  mapNameToFixturePlace,
} from "../../domain/repository/fixture-files.ts";
import type { GitFailure } from "../../domain/repository/git-failure.ts";
import {
  mapListedEntriesToPaths,
  mapListedEntriesToUnheldNames,
} from "../../domain/repository/listed-entry.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { RepositoryFailure } from "../../domain/repository/repository-failure.ts";
import {
  mapNameToVendoredPlace,
  type VendoredPlace,
} from "../../domain/repository/vendored-files.ts";
import type { Result } from "../../domain/result.ts";
import type { FolderFixtures } from "../../domain/settings/folder-fixtures.ts";
import { createNestedRepositories } from "../../domain/settings/nested-repositories.ts";
import {
  mapConventionsToScopedFolders,
  type ScopedConventions,
  type ScopedFolder,
} from "../../domain/settings/scoped-folders.ts";
import { SETTINGS_FILE_NAME } from "../../domain/settings/settings-file.ts";
import type { VendoredFolder } from "../../domain/settings/vendored.ts";
import type { FileTextPort } from "../ports/file-system/file-text-port.ts";
import type { GitPort } from "../ports/git-port.ts";
import type { PathPort } from "../ports/host/path-port.ts";

type TreeRequest = {
  readonly git: Pick<GitPort, "trackedEntries">;
  readonly fileText: Pick<FileTextPort, "exists">;
  readonly path: Pick<PathPort, "join">;
  readonly repoRoot: AbsolutePath;
  readonly excluded: readonly RepoPath[];
  readonly conventions: ScopedConventions;
  readonly eslintConfigRoots: readonly RepoPath[];
  readonly settingsFile: RepoPath;
};

const presenceOf = (
  request: TreeRequest & { readonly trackedPath: RepoPath },
): "present" | "absent" =>
  request.fileText.exists({
    path: request.path.join({ segments: [request.repoRoot, request.trackedPath] }),
  });

const mapFolderToTracking = (request: {
  readonly folder: RepoPath;
  readonly tracked: readonly string[];
}): "tracked" | "untracked" =>
  request.tracked.some((trackedPath) => trackedPath.startsWith(`${request.folder}/`))
    ? "tracked"
    : "untracked";

const mapNameToSetAside = (
  request: Pick<ScopedConventions, "fixtures" | "vendored"> & { readonly name: string },
): VendoredPlace | FixturePlace =>
  mapNameToVendoredPlace(request) === "vendored" ? "vendored" : mapNameToFixturePlace(request);

const createUncheckedPaths = (request: {
  readonly listed: readonly RepoPath[];
  readonly excluded: readonly RepoPath[];
  readonly nestedRepositories: readonly RepoPath[];
  readonly fixtures: readonly FolderFixtures[];
  readonly vendored: readonly VendoredFolder[];
}): readonly RepoPath[] =>
  request.listed.filter(
    (trackedPath) =>
      exclusionOf({ path: trackedPath, excluded: request.excluded }) === "excluded" ||
      exclusionOf({ path: trackedPath, excluded: request.nestedRepositories }) === "excluded" ||
      mapNameToSetAside({ ...request, name: trackedPath }) !== "checked",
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

const createUntrackedScope = (
  request: ScopedFolder & { readonly settingsFile: RepoPath },
): { readonly outcome: "failed"; readonly error: RepositoryFailure } => ({
  outcome: "failed",
  error: {
    kind: "convention-folder-untracked",
    key: request.key,
    folder: request.folder,
    settingsFile: request.settingsFile,
  },
});

const readHeldTree = (
  request: TreeRequest & {
    readonly listed: readonly RepoPath[];
    readonly trackedNames: readonly string[];
    readonly included: readonly RepoPath[];
    readonly nestedRepositories: readonly RepoPath[];
  },
): Result<CheckedTreeReading, RepositoryFailure> => {
  const { listed, included, nestedRepositories } = request;
  const present = included
    .filter(
      (trackedPath) =>
        exclusionOf({ path: trackedPath, excluded: nestedRepositories }) === "checked",
    )
    .filter((trackedPath) => presenceOf({ ...request, trackedPath }) === "present");
  const byPlace = Object.groupBy(present, (path) =>
    mapNameToSetAside({ ...request.conventions, name: path }),
  );
  const tracked = byPlace.checked ?? [];
  const fixtureFiles = byPlace.fixture ?? [];
  const vendoredFiles = byPlace.vendored ?? [];
  const declaredConfigRoots = request.eslintConfigRoots.filter(
    (folder) => exclusionOf({ path: folder, excluded: nestedRepositories }) === "checked",
  );
  const untracked = declaredConfigRoots.find(
    (folder) => mapFolderToTracking({ folder, tracked }) === "untracked",
  );
  return untracked === undefined
    ? {
        outcome: "ok",
        value: {
          tree: {
            tracked,
            unchecked: createUncheckedPaths({
              listed,
              excluded: request.excluded,
              nestedRepositories,
              fixtures: request.conventions.fixtures,
              vendored: request.conventions.vendored,
            }),
            declaredConfigRoots,
          },
          unmatchedExcludes: createUnmatchedExcludes({
            excluded: request.excluded,
            trackedNames: request.trackedNames,
          }),
          unmatchedFixtures: createUnmatchedFixtures({
            fixtures: request.conventions.fixtures,
            trackedNames: request.trackedNames,
          }),
          nestedRepositories,
          fixtureFiles,
          vendoredFiles,
        },
      }
    : createUntrackedRoot({ root: untracked, settingsFile: request.settingsFile });
};

export const readCheckedTree = (
  request: TreeRequest,
): Result<CheckedTreeReading, RepositoryFailure> => {
  const entries = request.git.trackedEntries({ repoRoot: request.repoRoot });
  if (entries.outcome === "failed") {
    return createUnlistedTree({ failure: entries.error });
  }
  const listed = mapListedEntriesToPaths({ entries: entries.value });
  const unheldNames = mapListedEntriesToUnheldNames({ entries: entries.value });
  const trackedNames = [...listed, ...unheldNames];
  const untrackedScope = mapConventionsToScopedFolders(request.conventions).find(
    ({ folder }) => mapFolderToTracking({ folder, tracked: trackedNames }) === "untracked",
  );
  if (untrackedScope !== undefined) {
    return createUntrackedScope({ ...untrackedScope, settingsFile: request.settingsFile });
  }
  const included = listed.filter(
    (trackedPath) => exclusionOf({ path: trackedPath, excluded: request.excluded }) === "checked",
  );
  const nestedRepositories = createNestedRepositories({
    tracked: included,
    settingsFile: SETTINGS_FILE_NAME,
  });
  const unheld = unheldNames.find(
    (name) =>
      mapNameToExclusion({ name, excluded: [...request.excluded, ...nestedRepositories] }) ===
        "checked" && mapNameToSetAside({ ...request.conventions, name }) === "checked",
  );
  return unheld === undefined
    ? readHeldTree({
        ...request,
        listed,
        trackedNames,
        included,
        nestedRepositories,
      })
    : {
        outcome: "failed",
        error: { kind: "git-failed", detail: { kind: "tracked-name-unheld", name: unheld } },
      };
};
