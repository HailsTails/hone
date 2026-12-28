import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import {
  compareFolderDepths,
  type RepositoryFolder,
} from "../../../../domain/repository/repository-folder.ts";
import type {
  FolderTestFileNames,
  TestFileNames,
  TestFiles,
} from "../../../../domain/settings/test-files.ts";
import { escapedGlobPath } from "./escaped-glob-path.ts";

export type SlicePlace =
  | { readonly kind: "around-the-slice" }
  | { readonly kind: "inside-the-slice"; readonly prefix: string }
  | { readonly kind: "beside-the-slice" };

export type TestFileRegion = {
  readonly within: RepositoryFolder;
  readonly directory: RepoPath | undefined;
  readonly prefix: string;
  readonly names: TestFileNames;
  readonly regionsBelow: readonly string[];
};

export const mapFolderToSlicePlace = (request: {
  readonly folder: RepositoryFolder;
  readonly sliceDirectory: RepoPath | undefined;
}): SlicePlace => {
  const { folder, sliceDirectory } = request;
  if (folder === ".") return { kind: "around-the-slice" };
  if (sliceDirectory === undefined)
    return { kind: "inside-the-slice", prefix: `${escapedGlobPath({ path: folder })}/` };
  if (`${sliceDirectory}/`.startsWith(`${folder}/`)) return { kind: "around-the-slice" };
  return folder.startsWith(`${sliceDirectory}/`)
    ? {
        kind: "inside-the-slice",
        prefix: `${escapedGlobPath({ path: folder.slice(sliceDirectory.length + 1) })}/`,
      }
    : { kind: "beside-the-slice" };
};

const listPrefixesBelow = (request: {
  readonly prefix: string;
  readonly prefixes: readonly string[];
}): readonly string[] =>
  request.prefixes
    .filter((prefix) => prefix !== request.prefix && prefix.startsWith(request.prefix))
    .map((prefix) => `${prefix}**`);

const findNamesAroundSlice = (request: {
  readonly entries: readonly FolderTestFileNames[];
  readonly sliceDirectory: RepoPath | undefined;
}): FolderTestFileNames | undefined =>
  request.entries
    .filter(
      ({ within }) =>
        mapFolderToSlicePlace({ folder: within, sliceDirectory: request.sliceDirectory }).kind ===
        "around-the-slice",
    )
    .toSorted((left, right) => compareFolderDepths({ left: right.within, right: left.within }))[0];

export const createTestFileRegions = (request: {
  readonly testFiles: TestFiles;
  readonly sliceDirectory: RepoPath | undefined;
}): readonly TestFileRegion[] => {
  const { testFiles, sliceDirectory } = request;
  const entries = testFiles.inFolders ?? [];
  const inside = entries.flatMap((names) => {
    const place = mapFolderToSlicePlace({ folder: names.within, sliceDirectory });
    return place.kind === "inside-the-slice" ? [{ names, prefix: place.prefix }] : [];
  });
  const prefixes = inside.map(({ prefix }) => prefix);
  return [
    {
      within: ".",
      directory: sliceDirectory,
      prefix: "",
      names: findNamesAroundSlice({ entries, sliceDirectory }) ?? testFiles,
      regionsBelow: listPrefixesBelow({ prefix: "", prefixes }),
    },
    ...inside.map(({ names, prefix }): TestFileRegion => ({
      within: names.within,
      directory: names.within,
      prefix,
      names,
      regionsBelow: listPrefixesBelow({ prefix, prefixes }),
    })),
  ];
};
