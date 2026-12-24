import { compareCodeUnits } from "../code-unit-order.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";
import { RECORDS_VERSION } from "./hone-records/records-layout.ts";

type FiledRecord<Written> = { readonly file: RepoPath; readonly record: Written };

export type FiledRecordsDocument<Written> = {
  readonly file: RepoPath;
  readonly version: typeof RECORDS_VERSION;
  readonly records: readonly Written[];
};

export const createRecordsDocuments = <Written>(request: {
  readonly filed: readonly FiledRecord<Written>[];
}): readonly FiledRecordsDocument<Written>[] =>
  [...new Set(request.filed.map(({ file }) => file))]
    .toSorted((left, right) => compareCodeUnits({ left, right }))
    .map((file) => ({
      file,
      version: RECORDS_VERSION,
      records: request.filed.filter((filed) => filed.file === file).map(({ record }) => record),
    }));
