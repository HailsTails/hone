import { createReviewSources } from "../../../domain/language-layer/review-sources.ts";
import {
  type HeldCheck,
  mapChecksToHeldChecks,
  type RuleContent,
  type SymptomUnheld,
} from "../../../domain/language-layer/rule-content.ts";
import type { Check, Symptom } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { Result } from "../../../domain/result.ts";
import type { EngineCheck } from "../../ports/engine/engine-run.ts";

export const mapHeldChecksToEngineChecks = (request: {
  readonly checks: readonly HeldCheck<"title" | "sourceFile" | "mayIndicate">[];
}): readonly EngineCheck[] =>
  request.checks.map((check) => ({
    name: check.name,
    symptom: {
      ruleSet: check.symptom.ruleSet,
      name: check.symptom.name,
      title: check.heldSymptom.title,
    },
    engines: check.engines,
    review: createReviewSources({ symptom: check.heldSymptom }),
  }));

export const mapContentToEngineChecks = (request: {
  readonly content: Pick<RuleContent<keyof Symptom, Check>, "symptom" | "checks">;
}): Result<readonly EngineCheck[], SymptomUnheld> => {
  const { content } = request;
  const checks = mapChecksToHeldChecks({ content, checks: content.checks });
  return checks.outcome === "failed"
    ? checks
    : { outcome: "ok", value: mapHeldChecksToEngineChecks({ checks: checks.value }) };
};
