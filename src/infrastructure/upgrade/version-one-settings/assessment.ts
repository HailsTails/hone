import { z } from "zod";

import {
  type Assessment,
  UNPINNED_FORFEITURE_ASSESSMENTS,
  type UnpinnedForfeitureAssessment,
} from "../../../domain/settings/assessment.ts";
import type { VersionOneSettingsFault } from "../../../domain/settings/upgrade/selection/version-one-settings-fault.ts";
import type { DeepReadonly, Equal } from "../../engines/protocol/runner-module/type-equality.ts";

const ASSESSMENT_CONCERNS = {
  forfeiture: z.enum(UNPINNED_FORFEITURE_ASSESSMENTS).default("this-run"),
};

const WAIVED_CLAUSES = "waivedClauses";

export const assessmentSchema = z.strictObject(ASSESSMENT_CONCERNS);

export const mapConcernToFault = (request: { readonly concern: string }): VersionOneSettingsFault =>
  request.concern === WAIVED_CLAUSES
    ? { kind: "waived-clauses-removed" }
    : {
        kind: "assessment-unknown",
        concern: request.concern,
        taken: Object.keys(ASSESSMENT_CONCERNS),
      };

export const DEFAULT_ASSESSMENT: Assessment<UnpinnedForfeitureAssessment> = assessmentSchema.parse(
  {},
);

export const isAssessmentSchemaEqual: Equal<
  DeepReadonly<z.output<typeof assessmentSchema>>,
  Assessment<UnpinnedForfeitureAssessment>
> = true;
