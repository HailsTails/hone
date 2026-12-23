import type { ParserText } from "../../../domain/report/parser-text.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { FilePresence } from "../../../domain/repository/file-presence.ts";
import type { Result } from "../../../domain/result.ts";

export type FileReadResult = Result<
  string,
  {
    readonly kind: "unreadable";
    readonly path: string;
    readonly detail: ParserText<"node">;
  }
>;

export type FileWriteResult = Result<
  void,
  {
    readonly kind: "unwritable";
    readonly path: string;
    readonly detail: ParserText<"node">;
  }
>;

export type FileTextPort = {
  readonly read: (request: { readonly path: string }) => FileReadResult;
  readonly exists: (request: { readonly path: string }) => FilePresence;
  readonly write: (request: { readonly path: string; readonly text: string }) => FileWriteResult;
};

export type ProjectedFileTextPort = Pick<FileTextPort, "read" | "exists"> & {
  readonly write: (request: {
    readonly path: AbsolutePath;
    readonly text: string;
  }) => FileWriteResult;
};
