import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import type { CheckScope } from "../../../../domain/rule-set/authored-rule-set-types.ts";
import type { TestFiles } from "../../../../domain/settings/test-files.ts";
import { escapedGlobPath } from "./escaped-glob-path.ts";
import { GENERATED_FOLDER_NAMES, GENERATED_ROOT_FOLDER_NAMES } from "./generated-folders.ts";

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

const escapedName = (name: string): string => escapedGlobPath({ path: name });

const sliceFoldersOf = (request: {
  readonly sliceDirectory: RepoPath | undefined;
  readonly testFiles: TestFiles;
}): SliceFolders => {
  const folders = request.sliceDirectory?.split("/") ?? [];
  if (
    GENERATED_ROOT_FOLDER_NAMES.includes(folders[0] ?? "") ||
    folders.some((folder) => GENERATED_FOLDER_NAMES.includes(folder))
  ) {
    return "generated";
  }
  return folders.some((folder) => request.testFiles.folders.includes(folder)) ? "test" : "source";
};

const authoredIgnores = (request: {
  readonly sliceDirectory: RepoPath | undefined;
}): readonly string[] => [
  ...DECLARATION_FILES,
  ...GENERATED_FOLDER_NAMES.map((folder) => `**/${escapedName(folder)}/**`),
  ...(request.sliceDirectory === undefined
    ? GENERATED_ROOT_FOLDER_NAMES.map((folder) => `${escapedName(folder)}/**`)
    : []),
];

const testFilePatterns = (request: {
  readonly testFiles: TestFiles;
  readonly sliceFolders: SliceFolders;
}): readonly string[] =>
  request.sliceFolders === "test"
    ? [`**/*.${TEST_EXTENSIONS}`]
    : [
        ...request.testFiles.folders.map(
          (folder) => `**/${escapedName(folder)}/**/*.${TEST_EXTENSIONS}`,
        ),
        ...request.testFiles.suffixes.map(
          (suffix) => `**/*.${escapedName(suffix)}.${TEST_EXTENSIONS}`,
        ),
      ];

const integrationTestPatterns = (request: { readonly testFiles: TestFiles }): readonly string[] =>
  request.testFiles.integrationSuffixes.flatMap((integration) => [
    ...(request.testFiles.suffixes.includes(integration)
      ? []
      : [`**/*.${escapedName(integration)}.${TEST_EXTENSIONS}`]),
    ...request.testFiles.suffixes.map(
      (suffix) => `**/*.${escapedName(integration)}.${escapedName(suffix)}.${TEST_EXTENSIONS}`,
    ),
  ]);

const productionIgnores = (request: { readonly testFiles: TestFiles }): readonly string[] => [
  ...request.testFiles.folders.map((folder) => `**/${escapedName(folder)}/**`),
  ...request.testFiles.suffixes.map((suffix) => `**/*.${escapedName(suffix)}.${SOURCE_EXTENSIONS}`),
];

const scopedPatternsOf = (request: {
  readonly scope: CheckScope;
  readonly testFiles: TestFiles;
  readonly sliceFolders: Exclude<SliceFolders, "generated">;
  readonly authored: readonly string[];
}): ScopePatterns => {
  switch (request.scope) {
    case "tests":
      return { reach: "patterns", files: testFilePatterns(request), ignores: request.authored };
    case "unit-tests":
      return {
        reach: "patterns",
        files: testFilePatterns(request),
        ignores: [...request.authored, ...integrationTestPatterns(request)],
      };
    case "production":
      return request.sliceFolders === "test"
        ? NOTHING
        : {
            reach: "patterns",
            files: [`**/*.${SOURCE_EXTENSIONS}`],
            ignores: [...request.authored, ...productionIgnores(request)],
          };
  }
};

export const scopePatternsOf = (request: {
  readonly scope: CheckScope;
  readonly testFiles: TestFiles;
  readonly sliceDirectory: RepoPath | undefined;
}): ScopePatterns => {
  const sliceFolders = sliceFoldersOf(request);
  return sliceFolders === "generated"
    ? NOTHING
    : scopedPatternsOf({ ...request, sliceFolders, authored: authoredIgnores(request) });
};
