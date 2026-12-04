import type { Assessment, ForfeitureAssessment } from "./assessment.ts";

export type RunSettings<
  Output extends string,
  Forfeiture extends ForfeitureAssessment = ForfeitureAssessment,
> = {
  readonly reportOutput: Output;
  readonly assessment: Assessment<Forfeiture>;
};
