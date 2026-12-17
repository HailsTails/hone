import type { OffBlock } from "../../../../../application/ports/engine/projection-steps.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { UnprojectedFolderReport } from "../../../../../domain/runner/mechanism-run.ts";
import type { EslintConfigLookup } from "../../../../../domain/settings/eslint-config-lookup.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { configuredDirectoriesOf } from "./checks-config-roots.ts";
import { directoryOf, fileNameOf } from "./checks-paths.ts";

export type ConfigRoot =
  | { readonly placement: "repository" }
  | { readonly placement: "package"; readonly directory: RepoPath };

const REPOSITORY_ROOT: ConfigRoot = { placement: "repository" };

const within = (request: {
  readonly path: string;
  readonly directory: string;
}): "within" | "outside" =>
  request.path === request.directory || request.path.startsWith(`${request.directory}/`)
    ? "within"
    : "outside";

export const nestedRepositoryFoldersOf = (request: {
  readonly trackedPaths: readonly RepoPath[];
  readonly settingsFile: string;
}): readonly string[] =>
  request.trackedPaths
    .filter((path) => fileNameOf({ path }) === request.settingsFile)
    .map((path) => directoryOf({ path }))
    .filter((directory) => directory !== "");

const insideNestedRepository = (request: {
  readonly directory: string;
  readonly nested: readonly string[];
}): "nested" | "own" =>
  request.nested.some(
    (nested) => within({ path: request.directory, directory: nested }) === "within",
  )
    ? "nested"
    : "own";

const compareCodeUnits = (left: string, right: string): number => {
  if (left < right) {
    return -1;
  }
  return left > right ? 1 : 0;
};

type RootsRequest = {
  readonly settingsFile: string;
  readonly trackedPaths: readonly RepoPath[];
  readonly declared: readonly RepoPath[];
  readonly lookup: EslintConfigLookup;
};

const findPackageDirectories = (request: RootsRequest): readonly RepoPath[] => {
  const nested = nestedRepositoryFoldersOf(request);
  const configured = configuredDirectoriesOf(request);
  return [...new Set([...configured, ...request.declared])]
    .filter((directory) => directory !== "")
    .filter((directory) => insideNestedRepository({ directory, nested }) === "own")
    .sort(compareCodeUnits)
    .map((directory) => repoPathSchema.parse(directory));
};

export const createConfigRoots = (request: RootsRequest): readonly ConfigRoot[] => [
  REPOSITORY_ROOT,
  ...findPackageDirectories(request).map((directory): ConfigRoot => ({
    placement: "package",
    directory,
  })),
];

export const mapRootToSlicePath = (request: {
  readonly root: ConfigRoot;
  readonly projectionFile: RepoPath;
}): RepoPath =>
  request.root.placement === "repository"
    ? request.projectionFile
    : repoPathSchema.parse(`${request.root.directory}/${request.projectionFile}`);

const createPackageOffBlock = (request: {
  readonly block: OffBlock;
  readonly directory: RepoPath;
}): readonly OffBlock[] => {
  const { block } = request;
  if (block.scope.kind === "every-file") {
    return [block];
  }
  const files = block.scope.files
    .filter((file) => within({ path: file, directory: request.directory }) === "within")
    .map((file) => repoPathSchema.parse(file.slice(request.directory.length + 1)));
  return files.length === 0 ? [] : [{ ...block, scope: { kind: "files", files } }];
};

export const createSliceOffBlocks = (request: {
  readonly root: ConfigRoot;
  readonly offBlocks: readonly OffBlock[];
}): readonly OffBlock[] => {
  const root = request.root;
  return root.placement === "repository"
    ? request.offBlocks
    : request.offBlocks.flatMap((block) =>
        createPackageOffBlock({ block, directory: root.directory }),
      );
};

const outermostOf = (request: { readonly nested: readonly string[] }): readonly string[] =>
  request.nested.filter(
    (folder) =>
      !request.nested.some(
        (other) => other !== folder && within({ path: folder, directory: other }) === "within",
      ),
  );

const holdingOf = (request: {
  readonly paths: readonly string[];
  readonly folder: string;
}): "holds" | "holds-none" =>
  request.paths.some((path) => within({ path, directory: request.folder }) === "within")
    ? "holds"
    : "holds-none";

export const nestedConfigurationFoldersOf = (request: {
  readonly trackedPaths: readonly RepoPath[];
  readonly settingsFile: string;
  readonly files: readonly RepoPath[];
}): readonly RepoPath[] =>
  outermostOf({ nested: nestedRepositoryFoldersOf(request) })
    .filter((folder) => holdingOf({ paths: request.files, folder }) === "holds")
    .sort(compareCodeUnits)
    .map((folder) => repoPathSchema.parse(folder));

export const unprojectedFoldersOf = (request: {
  readonly trackedPaths: readonly RepoPath[];
  readonly settingsFile: string;
  readonly files: readonly RepoPath[];
  readonly lookup: EslintConfigLookup;
}): readonly UnprojectedFolderReport[] => {
  const nested = nestedRepositoryFoldersOf(request);
  const outermostNested = outermostOf({ nested });
  const ownConfigured = configuredDirectoriesOf(request).filter(
    (directory) => directory !== "" && insideNestedRepository({ directory, nested }) === "nested",
  );
  return outermostOf({ nested: ownConfigured })
    .filter((folder) => holdingOf({ paths: request.files, folder }) === "holds")
    .sort(compareCodeUnits)
    .flatMap((folder) => {
      const selectionFolder = outermostNested.find(
        (candidate) => within({ path: folder, directory: candidate }) === "within",
      );
      return selectionFolder === undefined
        ? []
        : [
            {
              folder: repoPathSchema.parse(folder),
              selectionFolder: repoPathSchema.parse(selectionFolder),
            },
          ];
    });
};

export const findOrphanedSliceDirectories = (request: {
  readonly settingsFile: string;
  readonly projectionFile: RepoPath;
  readonly trackedPaths: readonly RepoPath[];
  readonly roots: readonly ConfigRoot[];
}): readonly RepoPath[] => {
  const nested = nestedRepositoryFoldersOf(request);
  const projectionFileName = fileNameOf({ path: request.projectionFile });
  const rooted = new Set<string>(
    request.roots.flatMap((root) => (root.placement === "package" ? [root.directory] : [])),
  );
  return request.trackedPaths
    .filter((path) => fileNameOf({ path }) === projectionFileName)
    .map((path) => directoryOf({ path }))
    .filter((directory) => directory !== "" && !rooted.has(directory))
    .filter((directory) => insideNestedRepository({ directory, nested }) === "own")
    .sort(compareCodeUnits)
    .map((directory) => repoPathSchema.parse(directory));
};
