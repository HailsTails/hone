import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { Result } from "../../src/domain/result.ts";

export type TemporaryFolderFailure =
  | { readonly kind: "temporary-folder-unwritten"; readonly detail: string }
  | { readonly kind: "target-index-directory-uncreatable"; readonly detail: string };

export type TemporaryFolderPlace = "sample" | "target-index";

export type TemporaryFolderPort = {
  readonly write: (request: {
    readonly place: TemporaryFolderPlace;
    readonly outside: AbsolutePath;
  }) => Result<AbsolutePath, TemporaryFolderFailure>;
};
