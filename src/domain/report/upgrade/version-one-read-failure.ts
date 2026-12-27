import type { ContentFileFailure } from "../../content-files/content-file-failure.ts";
import type { RepositoryFailure } from "../../repository/repository-failure.ts";
import type { RuleSetNameFailure } from "../../settings/settings-file-failure.ts";
import type { UpgradeReadFailure } from "./upgrade-read-failure.ts";
import type {
  ClauseSelectionFault,
  DuplicateClause,
  RecordsInBothLayouts,
  RecordsUnsplittable,
  VersionOneFileMalformed,
  VersionOneRunnerFailed,
} from "./version-one-load-failure.ts";

export type FileUnreadable = Extract<ContentFileFailure, { readonly kind: "file-unreadable" }>;

type FileUnwritable = Extract<ContentFileFailure, { readonly kind: "file-unwritable" }>;

export type VersionOneJsonFailure =
  | FileUnreadable
  | Extract<ContentFileFailure, { readonly kind: "file-malformed" | "unsupported-version" }>;

export type ExceptionRecordsReadFailure =
  | VersionOneJsonFailure
  | VersionOneFileMalformed
  | RecordsInBothLayouts;

export type ExceptionRecordsSplitFailure =
  | ExceptionRecordsReadFailure
  | RecordsUnsplittable
  | FileUnwritable;

export type SelectionFileFailure =
  | VersionOneJsonFailure
  | VersionOneFileMalformed
  | RuleSetNameFailure
  | DuplicateClause;

export type SelectionReadFailure = SelectionFileFailure | UpgradeReadFailure | ClauseSelectionFault;

export type VersionOneSourcesFailure = SelectionReadFailure | ExceptionRecordsReadFailure;

export type SelectedTreeFailure = SelectionReadFailure | RepositoryFailure;

export type VersionOneProjectionFailure = SelectedTreeFailure | VersionOneRunnerFailed;
