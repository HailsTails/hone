import {
  TYPESCRIPT_EXTENSIONS,
  TYPESCRIPT_FILE,
} from "../../../../domain/repository/checked-tree.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import type { CheckScope } from "../../../../domain/rule-set/authored-rule-set-types.ts";
import {
  findTestFileNames,
  type TestFileNames,
  type TestFiles,
} from "../../../../domain/settings/test-files.ts";

export { TYPESCRIPT_EXTENSIONS };

const JAVASCRIPT_EXTENSIONS: readonly string[] = ["js", "jsx", "mjs", "cjs"];

export const TEST_EXTENSIONS: readonly string[] = ["ts", "tsx"];

export const DECLARATION_EXTENSIONS: readonly string[] = ["ts", "mts", "cts"];

export const GENERATED_FOLDER_NAMES: readonly string[] = [
  "node_modules",
  "dist",
  "build",
  "coverage",
  ".git",
];

export const GENERATED_ROOT_FOLDER_NAMES: readonly string[] = ["vendor"];

export const mapFoldersToFolderScope = (request: {
  readonly folders: readonly string[];
}): "generated" | "authored" =>
  GENERATED_ROOT_FOLDER_NAMES.includes(request.folders[0] ?? "") ||
  request.folders.some((folder) => GENERATED_FOLDER_NAMES.includes(folder))
    ? "generated"
    : "authored";

export const mapFoldersToTestFolderRole = (request: {
  readonly folders: readonly string[];
  readonly names: TestFileNames;
}): "test" | "source" =>
  request.folders.some((folder) => request.names.folders.includes(folder)) ? "test" : "source";

const mapFileToFoldersAbove = (request: { readonly file: string }): readonly string[] =>
  request.file.split("/").slice(0, -1);

export const mapFileToFolderScope = (request: {
  readonly file: string;
}): "generated" | "authored" =>
  mapFoldersToFolderScope({ folders: mapFileToFoldersAbove(request) });

type TestFilesRequest = { readonly file: RepoPath; readonly testFiles: TestFiles };

const NAME_SUFFIX = /\.([^./]+)\.[^./]+$/;

export const mapFileToRole = (request: TestFilesRequest): "test" | "source" => {
  const names = findTestFileNames(request);
  const suffix = NAME_SUFFIX.exec(request.file)?.[1];
  return mapFoldersToTestFolderRole({
    folders: mapFileToFoldersAbove(request),
    names,
  }) === "test" ||
    (suffix !== undefined && names.suffixes.includes(suffix))
    ? "test"
    : "source";
};

export type TestKind = "unit" | "integration";

export const mapTestFileToKind = (request: TestFilesRequest): TestKind => {
  const { suffixes, integrationSuffixes } = findTestFileNames(request);
  const nameParts = (request.file.split("/").at(-1) ?? "").split(".").slice(1, -1);
  const lastPart = nameParts.at(-1);
  const kindPart =
    lastPart !== undefined && suffixes.includes(lastPart) ? nameParts.at(-2) : lastPart;
  return kindPart !== undefined && integrationSuffixes.includes(kindPart) ? "integration" : "unit";
};

export const mapFileToTestEligibility = (request: TestFilesRequest): "eligible" | "skipped" =>
  mapFileToSourceKind(request) === "test" ? "eligible" : "skipped";

const mapExtensionsToAlternatives = (extensions: readonly string[]): string =>
  `(?:${extensions.join("|")})`;

export const SCRIPT_FILE = new RegExp(
  `\\.${mapExtensionsToAlternatives([...TYPESCRIPT_EXTENSIONS, ...JAVASCRIPT_EXTENSIONS])}$`,
  "u",
);

export const DECLARATION_FILE = new RegExp(
  `\\.d\\.${mapExtensionsToAlternatives(DECLARATION_EXTENSIONS)}$`,
  "u",
);

const TEST_EXTENSION = new RegExp(`\\.${mapExtensionsToAlternatives(TEST_EXTENSIONS)}$`, "u");

export const mapFileToScriptEligibility = (request: {
  readonly file: string;
}): "eligible" | "skipped" =>
  SCRIPT_FILE.test(request.file) && mapFileToFolderScope(request) === "authored"
    ? "eligible"
    : "skipped";

export const typeScriptSourceEligibility = (request: {
  readonly file: string;
}): "eligible" | "skipped" =>
  !TYPESCRIPT_FILE.test(request.file) ||
  DECLARATION_FILE.test(request.file) ||
  mapFileToFolderScope(request) === "generated"
    ? "skipped"
    : "eligible";

export const mapFileToSourceKind = (
  request: TestFilesRequest,
): "production" | "test" | "skipped" => {
  if (typeScriptSourceEligibility(request) === "skipped") return "skipped";
  if (mapFileToRole(request) === "source") return "production";
  return TEST_EXTENSION.test(request.file) ? "test" : "skipped";
};

export const mapFileToCheckScopes = (request: TestFilesRequest): readonly CheckScope[] => {
  const kind = mapFileToSourceKind(request);
  if (kind === "skipped") return [];
  if (kind === "production") return ["production"];
  return mapTestFileToKind(request) === "unit" ? ["tests", "unit-tests"] : ["tests"];
};

export const mapFileToCheckReach = (
  request: TestFilesRequest & { readonly scope: CheckScope | undefined },
): "reached" | "outside" =>
  request.scope === undefined || mapFileToCheckScopes(request).includes(request.scope)
    ? "reached"
    : "outside";
