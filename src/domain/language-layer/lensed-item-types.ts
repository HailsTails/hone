import type { Standing } from "./authored-item-types.ts";

type ReviewLenses = readonly [
  "clean-architecture",
  "decomposition",
  "errors-as-data",
  "function-first",
  "naming",
  "ports-handed-in",
  "test-structure",
  "type-soundness",
  "zod-boundary",
];

export type ReviewLens = ReviewLenses[number];

export const REVIEW_LENSES: ReviewLenses = [
  "clean-architecture",
  "decomposition",
  "errors-as-data",
  "function-first",
  "naming",
  "ports-handed-in",
  "test-structure",
  "type-soundness",
  "zod-boundary",
];

export type PrincipleItem = { readonly lenses?: readonly ReviewLens[] | undefined };

export type RuleItem = {
  readonly principle: string;
  readonly standing: Standing;
  readonly namedBans?: readonly string[] | undefined;
  readonly lenses?: readonly ReviewLens[] | undefined;
};
