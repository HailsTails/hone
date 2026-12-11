import { NOT_ADOPTED, NOT_RUN } from "../rule-set/identifiers.ts";

export const UNPINNED_FORFEITURE_ASSESSMENTS = ["this-run", "elsewhere"] as const;

export const FORFEITURE_ASSESSMENTS = [
  ...UNPINNED_FORFEITURE_ASSESSMENTS,
  "no-new-findings",
] as const;

export const OVERRIDE_FORFEITURES = ["this-run", "no-new-findings"] as const;

export type OverrideForfeiture = (typeof OVERRIDE_FORFEITURES)[number];

export type UnpinnedForfeitureAssessment = (typeof UNPINNED_FORFEITURE_ASSESSMENTS)[number];
export type ForfeitureAssessment = (typeof FORFEITURE_ASSESSMENTS)[number];

export type Assessment<Policy extends ForfeitureAssessment = ForfeitureAssessment> = {
  readonly forfeiture: Policy;
};

export type AssessmentRequest = {
  readonly forfeiture: ForfeitureAssessment | undefined;
};

export const assessmentInEffect = (request: {
  readonly requested: AssessmentRequest;
  readonly configured: Assessment;
}): Assessment => ({
  forfeiture: request.requested.forfeiture ?? request.configured.forfeiture,
});

const withoutForfeiture = <Check extends { readonly forfeiture?: OverrideForfeiture }>(
  check: Check,
): Omit<Check, "forfeiture"> => {
  const { forfeiture, ...rest } = check;
  return rest;
};

export const checksUnderForfeiture = <
  Check extends { readonly forfeiture?: OverrideForfeiture },
>(request: {
  readonly requested: AssessmentRequest;
  readonly checks: readonly Check[];
}): readonly Omit<Check, "forfeiture">[] =>
  request.requested.forfeiture === undefined
    ? request.checks
    : request.checks.map((check) => withoutForfeiture(check));

export const WAIVED_CLAUSES_REPLACEMENT = `in clauses, mark a clause "${NOT_RUN}" when its mechanism does not run, or "${NOT_ADOPTED}" when its rule does not apply; see MIGRATING.md section 12`;

export const removedText = (request: {
  readonly removed: string;
  readonly instead: string;
}): string => `removed: ${JSON.stringify(request.removed)}; ${request.instead}`;
