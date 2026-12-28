import type { CatalogueReadFailure } from "../../src/domain/language-layer/catalogue-failure.ts";
import type { CheckAddressText } from "../../src/domain/language-layer/check-address-text.ts";
import { mapCatalogueToEngineChecks } from "../../src/domain/language-layer/engine-checks.ts";
import type { SymptomCatalogue } from "../../src/domain/language-layer/symptom-catalogue.ts";
import type { Result } from "../../src/domain/result.ts";
import type { EngineId } from "../../src/domain/rule-set/identifier-types.ts";
import type { CheckConformanceFailure } from "../../src/domain/runner/conformance-types.ts";

type ChecksHolding =
  | { readonly held: "catalogue"; readonly catalogue: Pick<SymptomCatalogue, "checks"> }
  | { readonly held: "none" };

type CheckProblem<Problem> = { readonly check: CheckAddressText; readonly problem: Problem };

type EngineConformanceFailure<Problem> =
  | { readonly kind: "catalogue-unread"; readonly failure: CatalogueReadFailure }
  | { readonly kind: "no-checks"; readonly engine: EngineId }
  | { readonly kind: "checks-unrun"; readonly checks: readonly CheckProblem<Problem>[] };

export type RunCheck<Problem> = (
  check: CheckAddressText,
) => Promise<Result<readonly CheckConformanceFailure[], Problem>>;

export const runEngineChecksConformance = async <Problem>(request: {
  readonly engine: EngineId;
  readonly catalogue: Result<ChecksHolding, CatalogueReadFailure>;
  readonly runCheck: RunCheck<Problem>;
}): Promise<Result<readonly CheckConformanceFailure[], EngineConformanceFailure<Problem>>> => {
  const { engine, catalogue } = request;
  if (catalogue.outcome === "failed") {
    return { outcome: "failed", error: { kind: "catalogue-unread", failure: catalogue.error } };
  }
  const checks =
    catalogue.value.held === "catalogue"
      ? mapCatalogueToEngineChecks({ checks: catalogue.value.catalogue.checks, engine })
      : [];
  if (checks.length === 0) {
    return { outcome: "failed", error: { kind: "no-checks", engine } };
  }
  const conformed = await Promise.all(
    checks.map(async (check) => ({ check, conformance: await request.runCheck(check) })),
  );
  const unrun = conformed.flatMap(({ check, conformance }) =>
    conformance.outcome === "failed" ? [{ check, problem: conformance.error }] : [],
  );
  return unrun.length > 0
    ? { outcome: "failed", error: { kind: "checks-unrun", checks: unrun } }
    : {
        outcome: "ok",
        value: conformed.flatMap(({ conformance }) =>
          conformance.outcome === "ok" ? conformance.value : [],
        ),
      };
};
