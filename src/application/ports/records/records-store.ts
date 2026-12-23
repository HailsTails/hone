import type { RecordsEdit } from "../../../domain/records/hone-records/records-edit.ts";
import type { ParserText } from "../../../domain/report/parser-text.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";

export type RecordsUnwritable = {
  readonly kind: "file-unwritable";
  readonly path: string;
  readonly detail: ParserText<"node">;
};

export type RecordsStore = {
  readonly apply: (request: { readonly edit: RecordsEdit }) => Result<void, RecordsUnwritable>;
};

export type RecordsStoreOf = (request: { readonly repoRoot: AbsolutePath }) => RecordsStore;
