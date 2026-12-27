import { isCatalogueName } from "../../language-layer/catalogue-name.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { isRepoPath } from "../../repository/repo-path.ts";
import type { Result } from "../../result.ts";
import { createRuleSetFacts, mapRecordsSegmentsToRuleSet } from "../../rule-set/rule-set-facts.ts";
import type { RuleSetIdentity } from "../../rule-set/rule-set-identity-types.ts";
import type { RecordsFolderKind } from "./hone-record.ts";
import { NAMED_FOLDER_KINDS, type NamedFolderKind } from "./named-folder-kind.ts";

export const RECORDS_VERSION = 2;

export const RECORDS_FOLDER = "hone-records";

export const RECORDS_FILE_EXTENSION = ".json";

export type SingleFileKind = Extract<RecordsFolderKind, "dependency-records">;

export const SINGLE_FILE_KINDS: readonly SingleFileKind[] = ["dependency-records"];

export type RecordsFileStanding =
  | {
      readonly standing: "named";
      readonly ruleSet: RuleSetIdentity;
      readonly kind: NamedFolderKind;
      readonly name: string;
    }
  | { readonly standing: "single"; readonly kind: SingleFileKind }
  | { readonly standing: "not-a-records-file" };

export type NotARecordsName = {
  readonly kind: "not-a-records-name";
  readonly folder: RepoPath;
  readonly name: string;
};

export type Misplaced = { readonly kind: "misplaced"; readonly belongsIn: RepoPath };

const NOT_A_RECORDS_FILE: RecordsFileStanding = { standing: "not-a-records-file" };

const namedKindOf = (request: { readonly folder: string }): NamedFolderKind | undefined =>
  NAMED_FOLDER_KINDS.find((candidate) => candidate === request.folder);

const namedFileOf = (request: {
  readonly ruleSet: RuleSetIdentity;
  readonly folder: string;
  readonly name: string;
}): RecordsFileStanding => {
  const kind = namedKindOf(request);
  return kind === undefined ||
    !request.name.endsWith(RECORDS_FILE_EXTENSION) ||
    request.name.length === RECORDS_FILE_EXTENSION.length
    ? NOT_A_RECORDS_FILE
    : {
        standing: "named",
        ruleSet: request.ruleSet,
        kind,
        name: request.name.slice(0, -RECORDS_FILE_EXTENSION.length),
      };
};

const singleFileOf = (request: { readonly name: string }): RecordsFileStanding => {
  const kind = SINGLE_FILE_KINDS.find(
    (candidate) => `${candidate}${RECORDS_FILE_EXTENSION}` === request.name,
  );
  return kind === undefined ? NOT_A_RECORDS_FILE : { standing: "single", kind };
};

export const mapRecordsFileToStanding = (request: {
  readonly recordsFolder: RepoPath;
  readonly file: RepoPath;
}): RecordsFileStanding => {
  const within = `${request.recordsFolder}/`;
  if (!request.file.startsWith(within)) {
    return NOT_A_RECORDS_FILE;
  }
  const [name, folder, ...placeReversed] = request.file
    .slice(within.length)
    .split("/")
    .toReversed();
  if (name === undefined) {
    return NOT_A_RECORDS_FILE;
  }
  if (folder === undefined) {
    return singleFileOf({ name });
  }
  const segments = placeReversed.toReversed();
  const ruleSet = mapRecordsSegmentsToRuleSet({ segments });
  return ruleSet === undefined ||
    segments.some((segment) => namedKindOf({ folder: segment }) !== undefined)
    ? NOT_A_RECORDS_FILE
    : namedFileOf({ ruleSet, folder, name });
};

export const createRecordsPathBeneath = (request: {
  readonly folder: RepoPath;
  readonly name: string;
}): Result<RepoPath, NotARecordsName> => {
  const path = `${request.folder}/${request.name}`;
  return isRepoPath(path)
    ? { outcome: "ok", value: path }
    : {
        outcome: "failed",
        error: { kind: "not-a-records-name", folder: request.folder, name: request.name },
      };
};

export const createNamedRecordsFile = (request: {
  readonly recordsFolder: RepoPath;
  readonly ruleSet: RuleSetIdentity;
  readonly kind: NamedFolderKind;
  readonly name: string;
}): Result<RepoPath, NotARecordsName> => {
  const segments = createRuleSetFacts({ ruleSet: request.ruleSet }).recordsSegments;
  const folder = createRecordsPathBeneath({
    folder: request.recordsFolder,
    name: [...segments, request.kind].join("/"),
  });
  if (folder.outcome === "failed") {
    return folder;
  }
  const file = `${folder.value}/${request.name}${RECORDS_FILE_EXTENSION}`;
  return isCatalogueName(request.name) && isRepoPath(file)
    ? { outcome: "ok", value: file }
    : {
        outcome: "failed",
        error: { kind: "not-a-records-name", folder: folder.value, name: request.name },
      };
};

export const createPlacedRecordsFile = (request: {
  readonly recordsFolder: RepoPath;
  readonly file: RepoPath;
  readonly ruleSet: RuleSetIdentity;
  readonly kind: NamedFolderKind;
  readonly name: string;
}): Result<RepoPath, NotARecordsName | Misplaced> => {
  const belongsIn = createNamedRecordsFile(request);
  if (belongsIn.outcome === "failed") {
    return belongsIn;
  }
  return request.file === belongsIn.value
    ? { outcome: "ok", value: request.file }
    : { outcome: "failed", error: { kind: "misplaced", belongsIn: belongsIn.value } };
};
