import {
  findCheckEngine,
  findQualifiedCheck,
  type FoundCheck,
} from "../language-layer/check-address.ts";
import type { Check, Engine } from "../language-layer/symptom-catalogue.ts";
import type { EngineId } from "../rule-set/identifier-types.ts";
import type { CheckFinding } from "./governance.ts";

export type FindingCheck<Held extends Check = Check> =
  | { readonly resolved: "check"; readonly check: Held; readonly engine: Engine }
  | { readonly resolved: "none" };

const UNRESOLVED: { readonly resolved: "none" } = { resolved: "none" };

const mapCheckToFindingCheck = <Held extends Check>(request: {
  readonly found: FoundCheck<Held>;
  readonly mechanism: EngineId;
}): FindingCheck<Held> => {
  const { found, mechanism } = request;
  if (found.found === "none") return UNRESOLVED;
  const engine = findCheckEngine({ check: found.check, engine: mechanism });
  return engine === undefined ? UNRESOLVED : { resolved: "check", check: found.check, engine };
};

export const resolveObservedCheck = <Held extends Check>(request: {
  readonly catalogue: { readonly checks: readonly Held[] };
  readonly observation: Pick<CheckFinding, "check" | "mechanism" | "ruleSet">;
}): FindingCheck<Held> => {
  const { catalogue, observation } = request;
  return mapCheckToFindingCheck({
    found: findQualifiedCheck({
      catalogue,
      ruleSet: observation.ruleSet,
      address: observation.check,
    }),
    mechanism: observation.mechanism,
  });
};
