import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import { compareFolderDepths, type RepositoryFolder } from "../repository/repository-folder.ts";
import { DEFAULT_FILE_CASINGS, type FolderCasing } from "../settings/casing.ts";
import type { HoneCheckOptions } from "./check-options.ts";

export type FolderCheckOptions = {
  readonly folder: RepositoryFolder;
  readonly checkOptions: HoneCheckOptions;
};

export const createFolderCheckOptions = (request: {
  readonly address: CheckAddressText;
  readonly casing: readonly FolderCasing[];
}): readonly FolderCheckOptions[] =>
  request.address === "name-off-its-casing#filename-case" &&
  request.casing.some(({ files }) => files !== undefined)
    ? request.casing
        .flatMap(({ folders, files = DEFAULT_FILE_CASINGS }) =>
          folders.map((folder): FolderCheckOptions => ({
            folder,
            checkOptions: { kind: "filename-case", casings: files },
          })),
        )
        .toSorted((left, right) => compareFolderDepths({ left: left.folder, right: right.folder }))
    : [];
