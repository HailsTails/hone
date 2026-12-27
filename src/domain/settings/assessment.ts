export const ASSESSING_RUNS = ["this-run", "elsewhere"] as const;

export type AssessingRun = (typeof ASSESSING_RUNS)[number];

export const UNPINNED_FORFEITURE_ASSESSMENTS = ASSESSING_RUNS;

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

export type ReplacedForfeiture = {
  readonly forfeiture: OverrideForfeiture;
  readonly by: ForfeitureAssessment;
};

type OverriddenCheck = { readonly forfeiture?: OverrideForfeiture };

export type CheckInForfeiture<Overridden extends OverriddenCheck> = Omit<Overridden, "forfeiture"> &
  OverriddenCheck & { readonly replaced?: ReplacedForfeiture };

const createReplacedCheck = <Overridden extends OverriddenCheck>(request: {
  readonly check: Overridden;
  readonly by: ForfeitureAssessment;
}): CheckInForfeiture<Overridden> => {
  const { forfeiture, ...rest } = request.check;
  return forfeiture === undefined ? rest : { ...rest, replaced: { forfeiture, by: request.by } };
};

export const mapChecksToForfeiture = <Overridden extends OverriddenCheck>(request: {
  readonly requested: AssessmentRequest;
  readonly checks: readonly Overridden[];
}): readonly CheckInForfeiture<Overridden>[] => {
  const by = request.requested.forfeiture;
  return by === undefined
    ? request.checks
    : request.checks.map((check) => createReplacedCheck({ check, by }));
};
