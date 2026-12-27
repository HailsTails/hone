import type { OwnedName } from "../rule-set/rule-set-identity.ts";
import { type CheckAddressText, mapCheckToAddressText } from "./check-address-text.ts";
import { mapServesToIndicated } from "./recipe-reach.ts";
import type { RuleContent } from "./rule-content.ts";
import {
  type AnsweredForm,
  type CheckAddress,
  type Pointed,
  mapPointToName,
  type RecipeExample,
} from "./symptom-catalogue.ts";

export type ExampleFault =
  | {
      readonly kind: "check-unheld";
      readonly recipe: string;
      readonly example: string;
      readonly check: CheckAddressText;
    }
  | {
      readonly kind: "example-not-indicated";
      readonly recipe: string;
      readonly example: string;
      readonly check: CheckAddressText;
      readonly symptom: string;
      readonly serves: readonly string[];
    }
  | {
      readonly kind: "example-form-undeclared";
      readonly recipe: string;
      readonly example: string;
      readonly check: CheckAddressText;
      readonly form: string;
    };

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
  const answering = {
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
          kind: "example-not-indicated",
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

export type UndeclaredForm = {
  readonly recipe: OwnedName;
  readonly example: string;
  readonly answered: AnsweredForm;
};

type DeclaredForms = Pick<RuleContent, "recipes" | "check">;

const mapFormToStanding = (request: {
  readonly content: Pick<DeclaredForms, "check">;
  readonly answered: AnsweredForm;
}): "declared" | "undeclared" | "check-unheld" => {
  const check = request.content.check(request.answered.check);
  if (check.outcome === "failed") {
    return "check-unheld";
  }
  return check.value.forms.some(({ name }) => name === request.answered.form)
    ? "declared"
    : "undeclared";
};

export const listUndeclaredForms = (request: {
  readonly content: DeclaredForms;
}): readonly UndeclaredForm[] => {
  const { content } = request;
  return content.recipes.flatMap(({ ruleSet, name, examples = [] }) =>
    examples.flatMap((example) =>
      example.answers
        .filter((answered) => mapFormToStanding({ content, answered }) === "undeclared")
        .map((answered) => ({ recipe: { ruleSet, name }, example: example.name, answered })),
    ),
  );
};
