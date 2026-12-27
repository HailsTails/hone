import type { AnsweredFile } from "../../runner/checks-run-report.ts";
import type { PlacedRecord } from "../hone-records/hone-record.ts";
import { mapRecordToAnsweredFiles } from "../hone-records/record-reach.ts";

export const answeredFilesOf = (request: {
  readonly records: readonly PlacedRecord[];
}): readonly AnsweredFile[] =>
  request.records.flatMap((placed) => mapRecordToAnsweredFiles({ record: placed.record }));
