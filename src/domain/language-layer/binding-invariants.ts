import type { Specific } from "./authored-item-types.ts";
import type { RuleContent } from "./rule-content.ts";
import {
  type CorrectUse,
  mapSymptomToAuthorisation,
  type SymptomAddress,
} from "./symptom-catalogue.ts";

export type BindingFault =
  | { readonly kind: "divergent-bindings"; readonly symptom: string }
  | {
      readonly kind: "binding-not-reported";
      readonly symptom: string;
      readonly specific: Specific;
    };

type BindingSymptom = {
  readonly symptom: SymptomAddress;
  readonly correctUses: readonly CorrectUse[];
};

export const listDivergentBindings = (request: BindingSymptom): readonly BindingFault[] => {
  const bindings = new Set(
    request.correctUses.flatMap((use) => ("binds" in use ? [use.binds.toSorted().join(" ")] : [])),
  );
  return bindings.size > 1 ? [{ kind: "divergent-bindings", symptom: request.symptom.name }] : [];
};

const mapSymptomToBoundSpecifics = (request: BindingSymptom): readonly Specific[] => {
  const authorisation = mapSymptomToAuthorisation({
    symptom: { correctUses: request.correctUses },
  });
  return authorisation.authorised === "binds" ? authorisation.specifics : [];
};

export const listUnreportedBindings = (
  request: BindingSymptom & { readonly content: Pick<RuleContent, "checksOfSymptom"> },
): readonly BindingFault[] => {
  const checks = request.content.checksOfSymptom(request.symptom);
  return mapSymptomToBoundSpecifics(request)
    .filter((specific) => !checks.some((check) => check.findingSpecifics.includes(specific)))
    .map((specific): BindingFault => ({
      kind: "binding-not-reported",
      symptom: request.symptom.name,
      specific,
    }));
};
