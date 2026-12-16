import type { RuleContent } from "../../../domain/language-layer/rule-content.ts";
import type { SymptomCatalogue } from "../../../domain/language-layer/symptom-catalogue.ts";
import type {
  RecordsAtBase,
  RecordsDocument,
  RecordsDocumentRefusal,
  RecordsReading,
} from "../../../domain/records/hone-records/hone-record.ts";
import type { Result } from "../../../domain/result.ts";

export type RecordsContent = Pick<RuleContent, "symptom" | "check" | "recipe" | "caseNamed">;

export type RecordsReader = {
  readonly recordsReadingOf: (request: {
    readonly documents: readonly RecordsDocument[];
    readonly catalogue: Pick<SymptomCatalogue, "symptoms" | "namedBans">;
    readonly content: RecordsContent;
    readonly base: RecordsAtBase;
  }) => Result<RecordsReading, readonly RecordsDocumentRefusal[]>;
};
