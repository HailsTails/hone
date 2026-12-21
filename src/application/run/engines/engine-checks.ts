import {
  type HeldCheck,
  mapChecksToHeldChecks,
  type RuleContent,
  type SymptomUnheld,
} from "../../../domain/language-layer/rule-content.ts";
import type { SymptomCatalogue } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { Result } from "../../../domain/result.ts";
import type { EngineCheck } from "../../ports/engine/engine-run.ts";

export const mapHeldChecksToEngineChecks = (request: {
  readonly checks: readonly HeldCheck<"title">[];
}): readonly EngineCheck[] =>
  request.checks.map((check) => ({
    name: check.name,
    symptom: {
      ruleSet: check.symptom.ruleSet,
      name: check.symptom.name,
      title: check.heldSymptom.title,
    },
    engines: check.engines,
  }));

export const mapContentToEngineChecks = (request: {
  readonly content: Pick<RuleContent, "symptom"> & {
    readonly catalogue: Pick<SymptomCatalogue, "checks">;
  };
}): Result<readonly EngineCheck[], SymptomUnheld> => {
  const { content } = request;
  const checks = mapChecksToHeldChecks({ content, checks: content.catalogue.checks });
  return checks.outcome === "failed"
    ? checks
    : { outcome: "ok", value: mapHeldChecksToEngineChecks({ checks: checks.value }) };
};
