import type { OffBlock } from "../../../../../application/ports/engine/projection-steps.ts";
import { compareCodeUnits } from "../../../../../domain/code-unit-order.ts";
import { createOutermostFolders } from "../../../../../domain/repository/outermost-folders.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { UnprojectedFolderReport } from "../../../../../domain/runner/unprojected-folder.ts";
import type { EslintConfigLookup } from "../../../../../domain/settings/eslint-config-lookup.ts";
import { createNestedRepositories } from "../../../../../domain/settings/nested-repositories.ts";
import type { SettingsFileName } from "../../../../../domain/settings/settings-file.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { createConfiguredDirectories } from "./checks-config-roots.ts";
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

const mapDirectoryToNesting = (request: {
  readonly directory: string;
  readonly nested: readonly string[];
}): "nested" | "own" =>
  request.nested.some(
    (nested) => within({ path: request.directory, directory: nested }) === "within",
  )
    ? "nested"
    : "own";

type RootsRequest = {
  readonly settingsFile: SettingsFileName;
  readonly trackedPaths: readonly RepoPath[];
  readonly declared: readonly RepoPath[];
  readonly lookup: EslintConfigLookup;
};

const createPackageDirectories = (request: RootsRequest): readonly RepoPath[] => {
  const nested = createNestedRepositories({
    tracked: request.trackedPaths,
    settingsFile: request.settingsFile,
  });
  const configured = createConfiguredDirectories(request);
  return [...new Set([...configured, ...request.declared])]
    .filter((directory) => directory !== "")
    .filter((directory) => mapDirectoryToNesting({ directory, nested }) === "own")
    .sort((left, right) => compareCodeUnits({ left, right }))
    .map((directory) => repoPathSchema.parse(directory));
};

export const createConfigRoots = (request: RootsRequest): readonly ConfigRoot[] => [
  REPOSITORY_ROOT,
  ...createPackageDirectories(request).map((directory): ConfigRoot => ({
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

const mapFolderToHolding = (request: {
  readonly paths: readonly string[];
  readonly folder: string;
}): "holds" | "holds-none" =>
  request.paths.some((path) => within({ path, directory: request.folder }) === "within")
    ? "holds"
    : "holds-none";

export const createNestedConfigurationFolders = (request: {
  readonly trackedPaths: readonly RepoPath[];
  readonly settingsFile: SettingsFileName;
  readonly files: readonly RepoPath[];
}): readonly RepoPath[] =>
  createNestedRepositories({ tracked: request.trackedPaths, settingsFile: request.settingsFile })
    .filter((folder) => mapFolderToHolding({ paths: request.files, folder }) === "holds")
    .toSorted((left, right) => compareCodeUnits({ left, right }));

export const createUnprojectedFolders = (request: {
  readonly trackedPaths: readonly RepoPath[];
  readonly settingsFile: SettingsFileName;
  readonly files: readonly RepoPath[];
  readonly lookup: EslintConfigLookup;
}): readonly UnprojectedFolderReport[] => {
  const nested = createNestedRepositories({
    tracked: request.trackedPaths,
    settingsFile: request.settingsFile,
  });
  const ownConfigured = createConfiguredDirectories(request).filter(
    (directory) => directory !== "" && mapDirectoryToNesting({ directory, nested }) === "nested",
  );
  return createOutermostFolders({ folders: ownConfigured })
    .filter((folder) => mapFolderToHolding({ paths: request.files, folder }) === "holds")
    .sort((left, right) => compareCodeUnits({ left, right }))
    .flatMap((folder) => {
      const selectionFolder = nested.find(
        (candidate) => within({ path: folder, directory: candidate }) === "within",
      );
      return selectionFolder === undefined
        ? []
        : [
            {
              folder: repoPathSchema.parse(folder),
              selectionFolder,
            },
          ];
    });
};

export const createOrphanedSliceDirectories = (request: {
  readonly settingsFile: SettingsFileName;
  readonly projectionFile: RepoPath;
  readonly trackedPaths: readonly RepoPath[];
  readonly roots: readonly ConfigRoot[];
}): readonly RepoPath[] => {
  const nested = createNestedRepositories({
    tracked: request.trackedPaths,
    settingsFile: request.settingsFile,
  });
  const projectionFileName = fileNameOf({ path: request.projectionFile });
  const rooted = new Set<string>(
    request.roots.flatMap((root) => (root.placement === "package" ? [root.directory] : [])),
  );
  return request.trackedPaths
    .filter((path) => fileNameOf({ path }) === projectionFileName)
    .map((path) => directoryOf({ path }))
    .filter((directory) => directory !== "" && !rooted.has(directory))
    .filter((directory) => mapDirectoryToNesting({ directory, nested }) === "own")
    .sort((left, right) => compareCodeUnits({ left, right }))
    .map((directory) => repoPathSchema.parse(directory));
};
