import { z } from "zod";

import type { TextForm } from "../../domain/json-values/field-refused.ts";
import type { RepositoryFolder } from "../../domain/repository/repository-folder.ts";
import type { TestFilesFault } from "../../domain/settings/settings-fault.ts";
import {
  DEFAULT_TEST_FILES,
  type TestFileNames,
  type TestFiles,
} from "../../domain/settings/test-files.ts";
import { folderNameSchema } from "./folder-name.ts";
import { NAME_PART } from "./name-part.ts";
import { mapValuesToRepeated } from "./repeated-values.ts";
import { repositoryFolderSchema } from "./repository-folder.ts";

export type TestFilesEntry = {
  readonly folders: readonly RepositoryFolder[];
  readonly names: TestFileNames;
};

export type TestFilesWire = {
  readonly folders: readonly RepositoryFolder[];
  readonly suffixes: TestFileNames["suffixes"];
  readonly testFolders: readonly string[];
  readonly integrationSuffixes: readonly string[];
};

const testFileSuffixSchema = z.stringFormat<TextForm>("test-file-suffix", NAME_PART);

const suffixesSchema = z.tuple([testFileSuffixSchema], testFileSuffixSchema);

const createTestFileNames = (request: {
  readonly suffixes: TestFileNames["suffixes"];
  readonly testFolders: readonly string[];
  readonly integrationSuffixes: readonly string[] | undefined;
}): TestFileNames => ({
  suffixes: request.suffixes,
  folders: request.testFolders,
  integrationSuffixes:
    request.integrationSuffixes ??
    DEFAULT_TEST_FILES.integrationSuffixes.filter((suffix) => !request.suffixes.includes(suffix)),
});

const objectFormSchema = z
  .strictObject({
    suffixes: suffixesSchema,
    folders: z.array(folderNameSchema),
    integrationSuffixes: z.array(testFileSuffixSchema).optional(),
  })
  .transform(({ suffixes, folders, integrationSuffixes }): readonly TestFilesEntry[] => [
    {
      folders: ["."],
      names: createTestFileNames({ suffixes, testFolders: folders, integrationSuffixes }),
    },
  ]);

const listFormSchema = z
  .array(
    z
      .strictObject({
        folders: z.array(repositoryFolderSchema).min(1),
        suffixes: suffixesSchema.optional(),
        testFolders: z.array(folderNameSchema).optional(),
        integrationSuffixes: z.array(testFileSuffixSchema).optional(),
      })
      .transform((entry): TestFilesEntry => ({
        folders: entry.folders,
        names: createTestFileNames({
          suffixes: entry.suffixes ?? DEFAULT_TEST_FILES.suffixes,
          testFolders: entry.testFolders ?? DEFAULT_TEST_FILES.folders,
          integrationSuffixes: entry.integrationSuffixes,
        }),
      })),
  )
  .min(1);

const objectSchema = z.record(z.string(), z.unknown());

export const findTestFilesSchema = (request: {
  readonly testFiles: unknown;
}): z.ZodType<readonly TestFilesEntry[]> =>
  objectSchema.safeParse(request.testFiles).success ? objectFormSchema : listFormSchema;

export const mapTestFilesToFaults = (request: {
  readonly testFiles: readonly TestFilesEntry[];
  readonly fixtures: readonly string[];
}): readonly TestFilesFault[] => {
  const { testFiles, fixtures } = request;
  const listed = testFiles.flatMap(({ folders }) => folders);
  const testFolders = new Set(testFiles.flatMap(({ names }) => names.folders));
  return [
    ...mapValuesToRepeated(listed).map((folder): TestFilesFault => ({
      kind: "test-files-folder-listed-twice",
      folder,
    })),
    ...testFiles.flatMap(({ names }) =>
      names.integrationSuffixes
        .filter((suffix) => names.suffixes.includes(suffix))
        .map((suffix): TestFilesFault => ({ kind: "suffix-in-two-roles", suffix })),
    ),
    ...fixtures
      .filter((folder) => testFolders.has(folder))
      .map((folder): TestFilesFault => ({ kind: "folder-in-two-roles", folder })),
  ];
};

export const mapEntriesToTestFiles = (entries: readonly TestFilesEntry[]): TestFiles => {
  const root = entries.find(({ folders }) => folders.includes("."));
  const inFolders = entries.flatMap(({ folders, names }) =>
    folders.flatMap((within) => (within === "." ? [] : [{ within, ...names }])),
  );
  const names = root?.names ?? DEFAULT_TEST_FILES;
  return inFolders.length === 0 ? names : { ...names, inFolders };
};

const mapNamesToWire = (request: {
  readonly within: RepositoryFolder;
  readonly names: TestFileNames;
}): TestFilesWire => ({
  folders: [request.within],
  suffixes: request.names.suffixes,
  testFolders: request.names.folders,
  integrationSuffixes: request.names.integrationSuffixes,
});

export const mapTestFilesToWire = (testFiles: TestFiles): readonly TestFilesWire[] => [
  mapNamesToWire({ within: ".", names: testFiles }),
  ...(testFiles.inFolders ?? []).map((names) => mapNamesToWire({ within: names.within, names })),
];
