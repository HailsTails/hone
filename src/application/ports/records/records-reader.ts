import type { RuleContent } from "../../../domain/language-layer/rule-content.ts";
import type { CheckContent, Symptom } from "../../../domain/language-layer/symptom-catalogue.ts";
import type {
  RecordsDocumentRefusal,
  RecordsReading,
} from "../../../domain/records/hone-records/hone-record.ts";
import type { Result } from "../../../domain/result.ts";
import type { RecordsAtBase, WrittenRecordsDocument } from "./written-records.ts";

export type RecordsContent<Each extends CheckContent = CheckContent> = Pick<
  RuleContent<keyof Symptom, Each>,
  "symptom" | "check" | "recipe" | "caseNamed" | "checks" | "symptoms" | "namedBans"
>;

export type RecordsReader = {
  readonly recordsReadingOf: (request: {
    readonly documents: readonly WrittenRecordsDocument[];
    readonly content: RecordsContent;
    readonly base: RecordsAtBase;
  }) => Result<RecordsReading, readonly RecordsDocumentRefusal[]>;
};
