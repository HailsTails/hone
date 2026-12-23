import type { ParserText } from "../../src/domain/report/parser-text.ts";
import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { Result } from "../../src/domain/result.ts";

export type DirectoryRemovalFailure = {
  readonly kind: "directory-unremoved";
  readonly directory: AbsolutePath;
  readonly detail: ParserText<"node">;
};

export type DirectoryRemovalPort = {
  readonly remove: (request: {
    readonly directory: AbsolutePath;
  }) => Result<null, DirectoryRemovalFailure>;
};
