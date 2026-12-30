import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";
import { mapFileToDeepestFolder, type RepositoryFolder } from "../repository/repository-folder.ts";
import {
  type CasingReach,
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

type JudgingCasingEntry = {
  readonly folder: RepositoryFolder;
  readonly entry: FolderCasing;
};

const mapEntryToJudgingCasing = (
  request: JudgingCasingEntry & {
    readonly reach: CasingReach;
  },
): JudgingCasing | undefined => {
  const { folder, entry } = request;
  switch (request.reach) {
    case "files":
      return entry.files === undefined
        ? undefined
        : { reach: "files", folder, casings: entry.files };
    case "identifiers":
      return entry.identifiers === undefined || Object.keys(entry.identifiers).length === 0
        ? undefined
        : { reach: "identifiers", folder, casings: entry.identifiers };
  }
};

const findJudgingCasingEntry = (request: {
  readonly file: RepoPath;
  readonly casing: readonly FolderCasing[];
}): JudgingCasingEntry | undefined => {
  const { file, casing } = request;
  const folder = mapFileToDeepestFolder({
    folders: casing.flatMap(({ folders }) => folders),
    file,
  });
  if (folder === undefined) return undefined;
  const entry = casing.find(({ folders }) => folders.includes(folder));
  return entry === undefined ? undefined : { folder, entry };
};

export type FindJudgingCasing = (request: {
  readonly check: CheckAddressText;
  readonly file: RepoPath;
}) => JudgingCasing | undefined;

export const createJudgingCasing = (request: {
  readonly casing: readonly FolderCasing[];
}): FindJudgingCasing => {
  const entries = new Map<RepoPath, JudgingCasingEntry | undefined>();
  return ({ check, file }) => {
    const reach = mapCheckToCasingReach(check);
    if (reach === undefined) return undefined;
    if (!entries.has(file)) {
      entries.set(file, findJudgingCasingEntry({ file, casing: request.casing }));
    }
    const entry = entries.get(file);
    return entry === undefined ? undefined : mapEntryToJudgingCasing({ ...entry, reach });
  };
};
