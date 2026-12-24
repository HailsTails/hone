import type { PieceSettings } from "../../../../domain/rule-set/authored-rule-set-types.ts";
import type { EngineId } from "../../../../domain/rule-set/identifier-types.ts";
import type { TypeNeed } from "../../../../domain/runner/type-need.ts";

export const UNTYPED_RULES = [
  "typescript/no-explicit-any",
  "eslint/max-params",
  "eslint/no-param-reassign",
  "eslint/no-nested-ternary",
] as const;

export const mapRuleToTypeNeed = (rule: string): TypeNeed =>
  UNTYPED_RULES.some((untyped) => untyped === rule) ? "needs-no-types" : "needs-types";

export const mapPieceToTypeNeed = (request: {
  readonly mechanism: EngineId;
  readonly settings: PieceSettings;
}): TypeNeed => {
  const { rule, pluginNamespace } = request.settings;
  return request.mechanism === "oxlint" && pluginNamespace === undefined && typeof rule === "string"
    ? mapRuleToTypeNeed(rule)
    : "needs-no-types";
};
