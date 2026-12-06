import type { AnsweredFile } from "../../runner/checks-run-report.ts";
import type { PlacedRecord } from "../hone-records/hone-record.ts";
import { mapRecordToFileAnswers } from "./record-reach.ts";

export const answeredFilesOf = (request: {
  readonly records: readonly PlacedRecord[];
}): readonly AnsweredFile[] =>
  request.records.flatMap((placed) =>
    mapRecordToFileAnswers({ record: placed.record }).map(
      ({ symptom, check, file }): AnsweredFile =>
        check === undefined
          ? { ruleSet: symptom.ruleSet, symptom: symptom.name, file }
          : { ruleSet: symptom.ruleSet, symptom: symptom.name, check, file },
    ),
  );
