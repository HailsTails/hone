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

export type ScopePatterns =
  | { readonly reach: "nothing" }
  | {
      readonly reach: "patterns";
      readonly files: readonly string[];
      readonly ignores: readonly string[];
    };

type SliceFolders = "generated" | "test" | "source";

const mapExtensionsToGlob = (extensions: readonly string[]): string => `{${extensions.join(",")}}`;

const SOURCE_EXTENSIONS = mapExtensionsToGlob(TYPESCRIPT_EXTENSIONS);

const TEST_FILE_EXTENSIONS = mapExtensionsToGlob(TEST_EXTENSIONS);

export const SOURCE_FILES = `**/*.${SOURCE_EXTENSIONS}`;

const DECLARATION_FILES: readonly string[] = DECLARATION_EXTENSIONS.map(
  (extension) => `**/*.d.${extension}`,
);

const NOTHING: ScopePatterns = { reach: "nothing" };

const mapNameToGlob = (name: string): string => escapedGlobPath({ path: name });

const mapSliceToFolders = (request: {
  readonly sliceDirectory: RepoPath | undefined;
  readonly testFiles: TestFiles;
}): SliceFolders => {
  const folders = request.sliceDirectory?.split("/") ?? [];
  return mapFoldersToFolderScope({ folders }) === "generated"
    ? "generated"
    : mapFoldersToTestFolderRole({ folders, testFiles: request.testFiles });
};

const createAuthoredIgnores = (request: {
  readonly sliceDirectory: RepoPath | undefined;
}): readonly string[] => [
  ...DECLARATION_FILES,
  ...GENERATED_FOLDER_NAMES.map((folder) => `**/${mapNameToGlob(folder)}/**`),
  ...(request.sliceDirectory === undefined
    ? GENERATED_ROOT_FOLDER_NAMES.map((folder) => `${mapNameToGlob(folder)}/**`)
    : []),
];

const createTestFilePatterns = (request: {
  readonly testFiles: TestFiles;
  readonly sliceFolders: SliceFolders;
}): readonly string[] =>
  request.sliceFolders === "test"
    ? [`**/*.${TEST_FILE_EXTENSIONS}`]
    : [
        ...request.testFiles.folders.map(
          (folder) => `**/${mapNameToGlob(folder)}/**/*.${TEST_FILE_EXTENSIONS}`,
        ),
        ...request.testFiles.suffixes.map(
          (suffix) => `**/*.${mapNameToGlob(suffix)}.${TEST_FILE_EXTENSIONS}`,
        ),
      ];

const createIntegrationTestPatterns = (request: {
  readonly testFiles: TestFiles;
}): readonly string[] =>
  request.testFiles.integrationSuffixes.flatMap((integration) => [
    ...(request.testFiles.suffixes.includes(integration)
      ? []
      : [`**/*.${mapNameToGlob(integration)}.${TEST_FILE_EXTENSIONS}`]),
    ...request.testFiles.suffixes.map(
      (suffix) =>
        `**/*.${mapNameToGlob(integration)}.${mapNameToGlob(suffix)}.${TEST_FILE_EXTENSIONS}`,
    ),
  ]);

const createProductionIgnores = (request: { readonly testFiles: TestFiles }): readonly string[] => [
  ...request.testFiles.folders.map((folder) => `**/${mapNameToGlob(folder)}/**`),
  ...request.testFiles.suffixes.map(
    (suffix) => `**/*.${mapNameToGlob(suffix)}.${SOURCE_EXTENSIONS}`,
  ),
];

export const createTestPatterns = (request: {
  readonly testFiles: TestFiles;
  readonly sliceDirectory: RepoPath | undefined;
}): readonly string[] =>
  mapSliceToFolders(request) === "test" ? [SOURCE_FILES] : createProductionIgnores(request);

const createScopedPatterns = (request: {
  readonly scope: CheckScope;
  readonly testFiles: TestFiles;
  readonly sliceFolders: Exclude<SliceFolders, "generated">;
  readonly authored: readonly string[];
}): ScopePatterns => {
  switch (request.scope) {
    case "tests":
      return {
        reach: "patterns",
        files: createTestFilePatterns(request),
        ignores: request.authored,
      };
    case "unit-tests":
      return {
        reach: "patterns",
        files: createTestFilePatterns(request),
        ignores: [...request.authored, ...createIntegrationTestPatterns(request)],
      };
    case "production":
      return request.sliceFolders === "test"
        ? NOTHING
        : {
            reach: "patterns",
            files: [SOURCE_FILES],
            ignores: [...request.authored, ...createProductionIgnores(request)],
          };
  }
};

export const createFolderPatterns = (request: {
  readonly folder: RepositoryFolder;
  readonly sliceDirectory: RepoPath | undefined;
}): readonly string[] => {
  const { folder, sliceDirectory } = request;
  if (folder === ".") return [SOURCE_FILES];
  if (sliceDirectory === undefined) return [`${mapNameToGlob(folder)}/${SOURCE_FILES}`];
  if (`${sliceDirectory}/`.startsWith(`${folder}/`)) return [SOURCE_FILES];
  return folder.startsWith(`${sliceDirectory}/`)
    ? [`${mapNameToGlob(folder.slice(sliceDirectory.length + 1))}/${SOURCE_FILES}`]
    : [];
};

export const createScopePatterns = (request: {
  readonly scope: CheckScope;
  readonly testFiles: TestFiles;
  readonly sliceDirectory: RepoPath | undefined;
}): ScopePatterns => {
  const sliceFolders = mapSliceToFolders(request);
  return sliceFolders === "generated"
    ? NOTHING
    : createScopedPatterns({ ...request, sliceFolders, authored: createAuthoredIgnores(request) });
};
