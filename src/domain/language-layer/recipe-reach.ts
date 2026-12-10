import { type Pointed, mapPointToName, type SymptomAddress } from "./symptom-catalogue.ts";

export type Indicated = "indicated" | "not-indicated";

export type ServingRecipe = { readonly name: string; readonly serves: readonly Pointed[] };

export type RecipeFault = {
  readonly kind: "recipe-not-indicated";
  readonly symptom: string;
  readonly recipe: string;
  readonly serves: readonly string[];
};

const mapPointToIndicated = (request: {
  readonly point: Pointed;
  readonly serves: Pointed;
}): Indicated => {
  const { point, serves } = request;
  if (point.kind === "rule") {
    return serves.kind === "rule" && serves.rule.name === point.rule.name
      ? "indicated"
      : "not-indicated";
  }
  const principle = serves.kind === "rule" ? serves.rule.principle : serves.principle;
  return principle.name === point.principle.name ? "indicated" : "not-indicated";
};

export const mapServesToIndicated = (request: {
  readonly points: readonly Pointed[];
  readonly serves: readonly Pointed[];
}): Indicated =>
  request.serves.some((serves) =>
    request.points.some((point) => mapPointToIndicated({ point, serves }) === "indicated"),
  )
    ? "indicated"
    : "not-indicated";

export const findRecipeFaults = (request: {
  readonly symptom: SymptomAddress;
  readonly points: readonly Pointed[];
  readonly recipes: readonly ServingRecipe[];
}): readonly RecipeFault[] =>
  request.recipes
    .filter(
      ({ serves }) => mapServesToIndicated({ points: request.points, serves }) === "not-indicated",
    )
    .map(({ name, serves }) => ({
      kind: "recipe-not-indicated",
      symptom: request.symptom.name,
      recipe: name,
      serves: serves.map((point) => mapPointToName({ point })),
    }));
