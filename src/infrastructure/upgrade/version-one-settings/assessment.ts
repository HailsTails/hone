import { z } from "zod";

import { DOC_SECTIONS, mapDocSectionToText } from "../../../domain/report/doc-section.ts";
import { NOT_ADOPTED, NOT_RUN } from "../../../domain/rule-set/identifiers.ts";
import {
  type Assessment,
  UNPINNED_FORFEITURE_ASSESSMENTS,
  type UnpinnedForfeitureAssessment,
} from "../../../domain/settings/assessment.ts";
import type { DeepReadonly, Equal } from "../../engines/protocol/runner-module/type-equality.ts";

const ASSESSMENT_CONCERNS = {
  forfeiture: z.enum(UNPINNED_FORFEITURE_ASSESSMENTS).default("this-run"),
};

const WAIVED_CLAUSES_REPLACEMENT = `in clauses, mark a clause "${NOT_RUN}" when its mechanism does not run, or "${NOT_ADOPTED}" when its rule does not apply; see ${mapDocSectionToText({ section: DOC_SECTIONS.waivedClauses })}`;

const REMOVED_CONCERNS: ReadonlyMap<string, string> = new Map([
  ["waivedClauses", WAIVED_CLAUSES_REPLACEMENT],
]);

const mapKeysToQuotedText = (request: { readonly keys: readonly string[] }): string =>
  request.keys.map((key) => JSON.stringify(key)).join(", ");

const mapRemovedKeyToText = (request: {
  readonly removed: string;
  readonly instead: string;
}): string => `removed: ${JSON.stringify(request.removed)}; ${request.instead}`;

const createRemovedKeyMessages = (request: {
  readonly keys: readonly string[];
}): readonly string[] =>
  request.keys.flatMap((key) => {
    const instead = REMOVED_CONCERNS.get(key);
    return instead === undefined ? [] : [mapRemovedKeyToText({ removed: key, instead })];
  });

const createUnbuiltKeyMessages = (request: {
  readonly keys: readonly string[];
}): readonly string[] => {
  const unbuilt = request.keys.filter((key) => !REMOVED_CONCERNS.has(key));
  return unbuilt.length === 0
    ? []
    : [
        `not available in this version: ${mapKeysToQuotedText({ keys: unbuilt })}; assessment takes ${mapKeysToQuotedText({ keys: Object.keys(ASSESSMENT_CONCERNS) })} only`,
      ];
};

export const assessmentSchema = z.strictObject(ASSESSMENT_CONCERNS, {
  error: (issue) =>
    issue.code === "unrecognized_keys"
      ? [
          ...createRemovedKeyMessages({ keys: issue.keys }),
          ...createUnbuiltKeyMessages({ keys: issue.keys }),
        ].join(". ")
      : undefined,
});

export const DEFAULT_ASSESSMENT: Assessment<UnpinnedForfeitureAssessment> = assessmentSchema.parse(
  {},
);

export const isAssessmentSchemaEqual: Equal<
  DeepReadonly<z.output<typeof assessmentSchema>>,
  Assessment<UnpinnedForfeitureAssessment>
> = true;
