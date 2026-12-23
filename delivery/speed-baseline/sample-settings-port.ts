import type { ParserText } from "../../src/domain/report/parser-text.ts";
import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../src/domain/repository/repo-path-types.ts";
import type { Result } from "../../src/domain/result.ts";

export type SampleSettingsFailure =
  | {
      readonly kind: "sample-settings-unread";
      readonly path: string;
      readonly detail: ParserText<"node">;
    }
  | {
      readonly kind: "sample-settings-unwritten";
      readonly path: string;
      readonly detail: ParserText<"node">;
    };

export type SampleSettingsPort = {
  readonly write: (request: {
    readonly honeRoot: AbsolutePath;
    readonly copy: AbsolutePath;
    readonly settings: RepoPath;
  }) => Result<null, SampleSettingsFailure>;
};
