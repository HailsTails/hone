import type { TypeNeed } from "../../../../domain/runner/type-need.ts";

export const UNTYPED_RULES = [
  "typescript/no-explicit-any",
  "eslint/max-params",
  "eslint/no-param-reassign",
  "eslint/no-nested-ternary",
] as const;

export const mapRuleToTypeNeed = (rule: string): TypeNeed =>
  UNTYPED_RULES.some((untyped) => untyped === rule) ? "needs-no-types" : "needs-types";
