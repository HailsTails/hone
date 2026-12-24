import type { StrictnessOption } from "../../../../domain/runner/strictness.ts";

const STRICTNESS_BY_RULE: ReadonlyMap<string, readonly StrictnessOption[]> = new Map([
  ["typescript/no-unnecessary-condition", ["strictNullChecks", "noUncheckedIndexedAccess"]],
]);

export const mapRuleToStrictness = (rule: string): readonly StrictnessOption[] =>
  STRICTNESS_BY_RULE.get(rule) ?? [];
