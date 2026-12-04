import { z } from "zod";

import {
  FORFEITURE_ASSESSMENTS,
  type ForfeitureAssessment,
} from "../../domain/settings/assessment.ts";
import type { Equal } from "../engines/protocol/runner-module/type-equality.ts";

export const forfeitureAssessmentSchema = z.enum(FORFEITURE_ASSESSMENTS);

export const isForfeitureAssessmentSchemaEqual: Equal<
  z.output<typeof forfeitureAssessmentSchema>,
  ForfeitureAssessment
> = true;
