import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import { compareFolderDepths, type RepositoryFolder } from "../repository/repository-folder.ts";
import {
  type CasingReach,
  DEFAULT_FILE_CASINGS,
  type FolderCasing,
  mapCheckToCasingReach,
  mapFolderCasingToReaches,
} from "../settings/casing.ts";
import { createNamingOptions, type HoneCheckOptions } from "./check-options.ts";

export type FolderCheckOptions = {
  readonly folder: RepositoryFolder;
  readonly checkOptions: HoneCheckOptions;
};

const optionsByReach: Readonly<Record<CasingReach, (entry: FolderCasing) => HoneCheckOptions>> = {
  files: ({ files }) => ({ kind: "filename-case", casings: files ?? DEFAULT_FILE_CASINGS }),
  identifiers: ({ identifiers = {} }) => createNamingOptions(identifiers),
};

export const createFolderCheckOptions = (request: {
  readonly address: CheckAddressText;
  readonly casing: readonly FolderCasing[];
}): readonly FolderCheckOptions[] => {
  const { casing } = request;
  const reach = mapCheckToCasingReach(request.address);
  if (reach === undefined || !casing.flatMap(mapFolderCasingToReaches).includes(reach)) return [];
  return casing
    .flatMap((entry) =>
      entry.folders.map((folder): FolderCheckOptions => ({
        folder,
        checkOptions: optionsByReach[reach](entry),
      })),
    )
    .toSorted((left, right) => compareFolderDepths({ left: left.folder, right: right.folder }));
};
