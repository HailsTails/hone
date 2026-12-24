import type { OwnedName } from "../rule-set/rule-set-identity.ts";
import { type CheckAddressText, mapCheckToAddressText } from "./check-address-text.ts";
import { mapServesToIndicated } from "./recipe-reach.ts";
import type { RuleContent } from "./rule-content.ts";
import {
  type CheckAddress,
  type Pointed,
  mapPointToName,
  type RecipeExample,
} from "./symptom-catalogue.ts";

type AnsweringExample = {
  readonly recipe: string;
  readonly example: string;
  readonly check: CheckAddressText;
};

export type ExampleFault =
  | (AnsweringExample & { readonly kind: "check-unheld" })
  | (AnsweringExample & {
      readonly kind: "recipe-not-indicated";
      readonly symptom: string;
      readonly serves: readonly string[];
    });

type CheckedExamples = {
  readonly recipe: OwnedName;
  readonly examples: readonly RecipeExample[];
  readonly serves: readonly Pointed[];
  readonly content: Pick<RuleContent, "check" | "pointsOfSymptom">;
};

const findCheckFaults = (
  request: CheckedExamples & { readonly example: string; readonly check: CheckAddress },
): readonly ExampleFault[] => {
  const { check, serves } = request;
  const answering: AnsweringExample = {
    recipe: request.recipe.name,
    example: request.example,
    check: mapCheckToAddressText({ check }),
  };
  const points = request.content.pointsOfSymptom(check.symptom);
  if (request.content.check(check).outcome === "failed" || points.outcome === "failed") {
    return [{ kind: "check-unheld", ...answering }];
  }
  return mapServesToIndicated({ points: points.value, serves }) === "indicated"
    ? []
    : [
        {
          kind: "recipe-not-indicated",
          ...answering,
          symptom: check.symptom.name,
          serves: serves.map((point) => mapPointToName({ point })),
        },
      ];
};

export const findExampleFaults = (request: CheckedExamples): readonly ExampleFault[] =>
  request.examples.flatMap(({ name, answers }) =>
    answers.flatMap(({ check }) => findCheckFaults({ ...request, example: name, check })),
  );
