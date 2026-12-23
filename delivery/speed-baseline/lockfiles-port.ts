import type { ParserText } from "../../src/domain/report/parser-text.ts";
import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { Result } from "../../src/domain/result.ts";

export type LockfilesFailure = {
  readonly kind: "lockfiles-unread";
  readonly detail: ParserText<"node">;
};

export type LockfilesPort = {
  readonly read: (request: {
    readonly directory: AbsolutePath;
  }) => Result<readonly string[], LockfilesFailure>;
};
