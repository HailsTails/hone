import type { ParserText } from "../../src/domain/report/parser-text.ts";
import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../src/domain/repository/repo-path-types.ts";
import type { Result } from "../../src/domain/result.ts";
import type { SettingsFileFault } from "../../src/domain/settings/settings-file.ts";

export type SampleSettingsFailure =
  | { readonly kind: "sample-settings-unread"; readonly path: string; readonly detail: string }
  | {
      readonly kind: "sample-settings-refused";
      readonly path: string;
      readonly fault: SettingsFileFault | ParserText<"json">;
    }
  | { readonly kind: "sample-settings-unwritten"; readonly path: string; readonly detail: string };

export type SampleEngines = readonly string[];

export type SampleSettingsPort = {
  readonly read: (request: {
    readonly honeRoot: AbsolutePath;
    readonly settings: RepoPath;
  }) => Result<SampleEngines, SampleSettingsFailure>;
  readonly write: (request: {
    readonly honeRoot: AbsolutePath;
    readonly copy: AbsolutePath;
    readonly settings: RepoPath;
  }) => Result<null, SampleSettingsFailure>;
};
