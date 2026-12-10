import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../src/domain/repository/repo-path-types.ts";
import type { Result } from "../../src/domain/result.ts";

export type SampleSettingsFailure =
  | { readonly kind: "sample-settings-unread"; readonly path: string; readonly detail: string }
  | { readonly kind: "sample-settings-unwritten"; readonly path: string; readonly detail: string };

export type SampleSettingsPort = {
  readonly write: (request: {
    readonly honeRoot: AbsolutePath;
    readonly copy: AbsolutePath;
    readonly settings: RepoPath;
  }) => Result<null, SampleSettingsFailure>;
};
