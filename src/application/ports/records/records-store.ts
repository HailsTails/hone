import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { WrittenRecordsEdit } from "./written-records.ts";

export type RecordsUnwritable = {
  readonly kind: "file-unwritable";
  readonly path: string;
  readonly detail: string;
};

export type RecordsStore = {
  readonly apply: (request: {
    readonly edit: WrittenRecordsEdit;
  }) => Result<void, RecordsUnwritable>;
};

export type RecordsStoreOf = (request: { readonly repoRoot: AbsolutePath }) => RecordsStore;
