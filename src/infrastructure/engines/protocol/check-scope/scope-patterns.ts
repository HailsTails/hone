import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import type { RepositoryFolder } from "../../../../domain/repository/repository-folder.ts";
import type { CheckScope } from "../../../../domain/rule-set/authored-rule-set-types.ts";
import type { TestFiles } from "../../../../domain/settings/test-files.ts";
import { escapedGlobPath } from "./escaped-glob-path.ts";
import {
  DECLARATION_EXTENSIONS,
  GENERATED_FOLDER_NAMES,
  GENERATED_ROOT_FOLDER_NAMES,
  mapFoldersToFolderScope,
  mapFoldersToTestFolderRole,
  TEST_EXTENSIONS,
  TYPESCRIPT_EXTENSIONS,
} from "./source-scope.ts";
import {
  createTestFileRegions,
  mapFolderToSlicePlace,
  type TestFileRegion,
} from "./test-file-regions.ts";

export type ScopePatterns = {
  readonly within: RepositoryFolder;
  readonly files: readonly string[];
  readonly ignores: readonly string[];
};

type RegionFolders = "generated" | "test" | "source";

const mapExtensionsToGlob = (extensions: readonly string[]): string => `{${extensions.join(",")}}`;

const SOURCE_EXTENSIONS = mapExtensionsToGlob(TYPESCRIPT_EXTENSIONS);

const TEST_FILE_EXTENSIONS = mapExtensionsToGlob(TEST_EXTENSIONS);

export const SOURCE_FILES = `**/*.${SOURCE_EXTENSIONS}`;

const DECLARATION_FILES: readonly string[] = DECLARATION_EXTENSIONS.map(
  (extension) => `**/*.d.${extension}`,
);

const mapRegionToFolders = (region: TestFileRegion): RegionFolders => {
  const folders = region.directory?.split("/") ?? [];
  return mapFoldersToFolderScope({ folders }) === "generated"
    ? "generated"
    : mapFoldersToTestFolderRole({ folders, names: region.names });
};

const createAuthoredIgnores = (request: {
  readonly sliceDirectory: RepoPath | undefined;
}): readonly string[] => [
  ...DECLARATION_FILES,
  ...GENERATED_FOLDER_NAMES.map((folder) => `**/${escapedGlobPath({ path: folder })}/**`),
  ...(request.sliceDirectory === undefined
    ? GENERATED_ROOT_FOLDER_NAMES.map((folder) => `${escapedGlobPath({ path: folder })}/**`)
    : []),
];

const createTestFilePatterns = (request: {
  readonly region: TestFileRegion;
  readonly folders: RegionFolders;
}): readonly string[] => {
  const { names, prefix } = request.region;
  return request.folders === "test"
    ? [`${prefix}**/*.${TEST_FILE_EXTENSIONS}`]
    : [
        ...names.folders.map(
          (folder) =>
            `${prefix}**/${escapedGlobPath({ path: folder })}/**/*.${TEST_FILE_EXTENSIONS}`,
        ),
        ...names.suffixes.map(
          (suffix) => `${prefix}**/*.${escapedGlobPath({ path: suffix })}.${TEST_FILE_EXTENSIONS}`,
        ),
      ];
};

const createIntegrationTestPatterns = (region: TestFileRegion): readonly string[] =>
  region.names.integrationSuffixes.flatMap((integration) => [
    ...(region.names.suffixes.includes(integration)
      ? []
      : [`${region.prefix}**/*.${escapedGlobPath({ path: integration })}.${TEST_FILE_EXTENSIONS}`]),
    ...region.names.suffixes.map(
      (suffix) =>
        `${region.prefix}**/*.${escapedGlobPath({ path: integration })}.${escapedGlobPath({ path: suffix })}.${TEST_FILE_EXTENSIONS}`,
    ),
  ]);

const createProductionIgnores = (region: TestFileRegion): readonly string[] => [
  ...region.names.folders.map(
    (folder) => `${region.prefix}**/${escapedGlobPath({ path: folder })}/**`,
  ),
  ...region.names.suffixes.map(
    (suffix) => `${region.prefix}**/*.${escapedGlobPath({ path: suffix })}.${SOURCE_EXTENSIONS}`,
  ),
];

export const createTestPatterns = (request: {
  readonly testFiles: TestFiles;
  readonly sliceDirectory: RepoPath | undefined;
}): readonly ScopePatterns[] =>
  createTestFileRegions(request).map((region) => ({
    within: region.within,
    files:
      mapRegionToFolders(region) === "test"
        ? [`${region.prefix}${SOURCE_FILES}`]
        : createProductionIgnores(region),
    ignores: region.regionsBelow,
  }));

const createRegionPatterns = (request: {
  readonly scope: CheckScope;
  readonly region: TestFileRegion;
  readonly folders: Exclude<RegionFolders, "generated">;
  readonly authored: readonly string[];
}): readonly ScopePatterns[] => {
  const { region } = request;
  const ignores = [...request.authored, ...region.regionsBelow];
  switch (request.scope) {
    case "tests":
      return [{ within: region.within, files: createTestFilePatterns(request), ignores }];
    case "unit-tests":
      return [
        {
          within: region.within,
          files: createTestFilePatterns(request),
          ignores: [...ignores, ...createIntegrationTestPatterns(region)],
        },
      ];
    case "production":
      return request.folders === "test"
        ? []
        : [
            {
              within: region.within,
              files: [`${region.prefix}${SOURCE_FILES}`],
              ignores: [...ignores, ...createProductionIgnores(region)],
            },
          ];
  }
};

export const createFolderPatterns = (request: {
  readonly folder: RepositoryFolder;
  readonly sliceDirectory: RepoPath | undefined;
}): readonly string[] => {
  const place = mapFolderToSlicePlace(request);
  switch (place.kind) {
    case "around-the-slice":
      return [SOURCE_FILES];
    case "inside-the-slice":
      return [`${place.prefix}${SOURCE_FILES}`];
    case "beside-the-slice":
      return [];
  }
};

export const createScopePatterns = (request: {
  readonly scope: CheckScope;
  readonly testFiles: TestFiles;
  readonly sliceDirectory: RepoPath | undefined;
}): readonly ScopePatterns[] => {
  const authored = createAuthoredIgnores(request);
  return createTestFileRegions(request).flatMap((region) => {
    const folders = mapRegionToFolders(region);
    return folders === "generated"
      ? []
      : createRegionPatterns({ scope: request.scope, region, folders, authored });
  });
};
