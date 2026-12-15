import type { Branded } from "../repository/branded.ts";
import type { Result } from "../result.ts";
import type { StaticRuleSetName } from "../rule-set/create-rule-set-name.ts";

export const CATALOGUE_NAME = "[a-z][a-z0-9]*(?:-[a-z0-9]+)*";

const WHOLE_CATALOGUE_NAME = new RegExp(`^${CATALOGUE_NAME}$`);

export type CatalogueName = Branded<string, "CatalogueName">;

type StaticCatalogueName<Text extends string> = Text extends `${string}--${string}` | `${string}-`
  ? never
  : StaticRuleSetName<Text>;

export const isCatalogueName = (text: string): text is CatalogueName =>
  WHOLE_CATALOGUE_NAME.test(text);

export type CatalogueNameRefused = { readonly kind: "not-a-catalogue-name" };

export const createCatalogueName = <Text extends string>(
  text: StaticCatalogueName<Text>,
): Result<CatalogueName, CatalogueNameRefused> =>
  isCatalogueName(text)
    ? { outcome: "ok", value: text }
    : { outcome: "failed", error: { kind: "not-a-catalogue-name" } };
