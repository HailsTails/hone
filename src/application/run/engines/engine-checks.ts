import {
  createHeldChecks,
  type HeldChecks,
  type SymptomUnheld,
} from "../../../domain/language-layer/rule-content.ts";
import type { SymptomCatalogue } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { Result } from "../../../domain/result.ts";
import type { EngineCheck } from "../../ports/engine/engine-run.ts";

export const mapHeldChecksToEngineChecks = (request: {
  readonly held: HeldChecks<"title">;
}): readonly EngineCheck[] =>
  request.held.map((check) => ({
    name: check.name,
    symptom: {
      ruleSet: check.symptom.ruleSet,
      name: check.symptom.name,
      title: check.heldSymptom.title,
    },
    engines: check.engines,
  }));

export const mapCataloguesToEngineChecks = (request: {
  readonly catalogues: readonly Pick<SymptomCatalogue, "checks" | "symptoms">[];
}): Result<readonly EngineCheck[], SymptomUnheld> => {
  const held = createHeldChecks(request);
  return held.outcome === "failed"
    ? held
    : { outcome: "ok", value: mapHeldChecksToEngineChecks({ held: held.value }) };
};
