import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";
import { mapFileToDeepestFolder, type RepositoryFolder } from "../repository/repository-folder.ts";
import {
  type FileCasing,
  type FolderCasing,
  type IdentifierCasingChoices,
  mapCheckToCasingReach,
} from "./casing.ts";

export type JudgingCasing =
  | {
      readonly reach: "files";
      readonly folder: RepositoryFolder;
      readonly casings: readonly FileCasing[];
    }
  | {
      readonly reach: "identifiers";
      readonly folder: RepositoryFolder;
      readonly casings: IdentifierCasingChoices;
    };

const mapEntryToJudgingCasing = (request: {
  readonly check: CheckAddressText;
  readonly folder: RepositoryFolder;
  readonly entry: FolderCasing;
}): JudgingCasing | undefined => {
  const { folder, entry } = request;
  switch (mapCheckToCasingReach(request.check)) {
    case "files":
      return entry.files === undefined
        ? undefined
        : { reach: "files", folder, casings: entry.files };
    case "identifiers":
      return entry.identifiers === undefined || Object.keys(entry.identifiers).length === 0
        ? undefined
        : { reach: "identifiers", folder, casings: entry.identifiers };
    case undefined:
      return undefined;
  }
};

export const findJudgingCasing = (request: {
  readonly check: CheckAddressText;
  readonly file: RepoPath;
  readonly casing: readonly FolderCasing[];
}): JudgingCasing | undefined => {
  const { check, file, casing } = request;
  const folder = mapFileToDeepestFolder({
    folders: casing.flatMap(({ folders }) => folders),
    file,
  });
  const entry = casing.find(({ folders }) => folders.some((listed) => listed === folder));
  return folder === undefined || entry === undefined
    ? undefined
    : mapEntryToJudgingCasing({ check, folder, entry });
};
