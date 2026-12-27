import type { RepoPath } from "../repository/repo-path-types.ts";
import type { GeneratedFiles, Layer } from "../settings/conventions.ts";
import type { Edition } from "./edition-types.ts";

export type {
  ClauseExceptions,
  ClauseSettingDeclaration,
  ClauseSettingDeclarations,
} from "./authored-rule-set-types.ts";

export type AlongsideFile = {
  readonly fileName: RepoPath;
  readonly source: string;
};

export type SourceCase = {
  readonly name: string;
  readonly fileName: RepoPath;
  readonly source: string;
  readonly expectedLines: readonly number[];
  readonly edition?: Edition | undefined;
  readonly layers?: readonly Layer[] | undefined;
  readonly generated?: Pick<GeneratedFiles, "outsideParty"> | undefined;
  readonly alongside?: readonly [AlongsideFile, ...AlongsideFile[]] | undefined;
};
