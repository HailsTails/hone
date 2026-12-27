import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";

export type IgnoredState = "ignored" | "checked";

export type ConfigFileSearch =
  | { readonly kind: "found"; readonly path: string }
  | { readonly kind: "none" }
  | { readonly kind: "unknown" };

export type RuleState =
  | { readonly state: "file-ignored" }
  | { readonly state: "rule-absent" }
  | {
      readonly state: "configured";
      readonly severity: 0 | 1 | 2;
      readonly options: readonly unknown[];
    };

export type FileSetting =
  | { readonly ignored: "ignored" }
  | {
      readonly ignored: "checked";
      readonly states: readonly { readonly ruleId: string; readonly state: RuleState }[];
    };

export type FileReading = {
  readonly configFile: ConfigFileSearch;
  readonly setting: Result<FileSetting, RunnerFailure>;
};

export type FileReadings = ReadonlyMap<RepoPath, FileReading>;

export type FolderConfigFiles = ReadonlyMap<RepoPath, ConfigFileSearch>;

export type QueryInstance = {
  readonly read: (request: {
    readonly files: readonly RepoPath[];
    readonly ruleIds: readonly string[];
  }) => Promise<FileReadings>;
  readonly readConfigFiles: (request: {
    readonly folders: readonly RepoPath[];
  }) => Promise<FolderConfigFiles>;
};
