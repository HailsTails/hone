import type { RuleContent } from "./rule-content.ts";
import {
  type CorrectUse,
  mapCheckToPartyNaming,
  mapSymptomToAuthorisation,
  type SymptomAddress,
} from "./symptom-catalogue.ts";

export type BindingFault =
  | { readonly kind: "divergent-bindings"; readonly symptom: string }
  | { readonly kind: "binding-not-reported"; readonly symptom: string; readonly check: string };

type BindingSymptom = {
  readonly symptom: SymptomAddress;
  readonly correctUses: readonly CorrectUse[];
};

export const listDivergentBindings = (request: BindingSymptom): readonly BindingFault[] => {
  const bindings = new Set(
    request.correctUses.flatMap((use) => ("binding" in use ? [use.binding] : [])),
  );
  return bindings.size > 1 ? [{ kind: "divergent-bindings", symptom: request.symptom.name }] : [];
};

export const listUnreportedBindings = (
  request: BindingSymptom & { readonly content: Pick<RuleContent, "checksOfSymptom"> },
): readonly BindingFault[] =>
  mapSymptomToAuthorisation({ symptom: { correctUses: request.correctUses } }) ===
  "check-file-and-outside-party"
    ? request.content
        .checksOfSymptom(request.symptom)
        .filter((check) => mapCheckToPartyNaming({ check }) === "names-no-party")
        .map((check): BindingFault => ({
          kind: "binding-not-reported",
          symptom: request.symptom.name,
          check: check.name,
        }))
    : [];
