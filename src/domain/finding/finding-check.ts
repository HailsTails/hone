import type { CheckEngines, ObservedCheckMiss } from "../language-layer/rule-content.ts";
import type { Check } from "../language-layer/symptom-catalogue.ts";
import type { Result } from "../result.ts";
import type { CheckFinding } from "./governance.ts";

export const resolveObservedCheck = (request: {
  readonly engines: CheckEngines;
  readonly observation: Pick<CheckFinding, "check" | "mechanism" | "ruleSet">;
}): Result<Check, ObservedCheckMiss> => {
  const { observation } = request;
  return request.engines.checkOnEngine({
    ruleSet: observation.ruleSet,
    check: observation.check,
    engine: observation.mechanism,
  });
};
