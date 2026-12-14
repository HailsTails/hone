import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import type { CheckScope } from "../../../../domain/rule-set/authored-rule-set-types.ts";
import type { TestFiles } from "../../../../domain/settings/test-files.ts";
import { escapedGlobPath } from "./escaped-glob-path.ts";
import {
  GENERATED_FOLDER_NAMES,
  GENERATED_ROOT_FOLDER_NAMES,
  mapFoldersToFolderScope,
  mapFoldersToTestFolderRole,
} from "./source-scope.ts";

export type ScopePatterns =
  | { readonly reach: "nothing" }
  | {
      readonly reach: "patterns";
      readonly files: readonly string[];
      readonly ignores: readonly string[];
    };

type SliceFolders = "generated" | "test" | "source";

const SOURCE_EXTENSIONS = "{ts,tsx,mts,cts}";

const TEST_EXTENSIONS = "{ts,tsx}";

const DECLARATION_FILES: readonly string[] = ["**/*.d.ts", "**/*.d.mts", "**/*.d.cts"];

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
    ? [`**/*.${TEST_EXTENSIONS}`]
    : [
        ...request.testFiles.folders.map(
          (folder) => `**/${mapNameToGlob(folder)}/**/*.${TEST_EXTENSIONS}`,
        ),
        ...request.testFiles.suffixes.map(
          (suffix) => `**/*.${mapNameToGlob(suffix)}.${TEST_EXTENSIONS}`,
        ),
      ];

const createIntegrationTestPatterns = (request: {
  readonly testFiles: TestFiles;
}): readonly string[] =>
  request.testFiles.integrationSuffixes.flatMap((integration) => [
    ...(request.testFiles.suffixes.includes(integration)
      ? []
      : [`**/*.${mapNameToGlob(integration)}.${TEST_EXTENSIONS}`]),
    ...request.testFiles.suffixes.map(
      (suffix) => `**/*.${mapNameToGlob(integration)}.${mapNameToGlob(suffix)}.${TEST_EXTENSIONS}`,
    ),
  ]);

const createProductionIgnores = (request: { readonly testFiles: TestFiles }): readonly string[] => [
  ...request.testFiles.folders.map((folder) => `**/${mapNameToGlob(folder)}/**`),
  ...request.testFiles.suffixes.map(
    (suffix) => `**/*.${mapNameToGlob(suffix)}.${SOURCE_EXTENSIONS}`,
  ),
];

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
            files: [`**/*.${SOURCE_EXTENSIONS}`],
            ignores: [...request.authored, ...createProductionIgnores(request)],
          };
  }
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
