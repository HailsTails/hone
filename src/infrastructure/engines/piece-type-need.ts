import type { PieceSettings } from "../../domain/rule-set/authored-rule-set-types.ts";
import type { EngineId } from "../../domain/rule-set/identifier-types.ts";
import type { TypeNeed } from "../../domain/runner/type-need.ts";
import { mapRuleToTypeNeed } from "./oxlint/runner/rule-type-need.ts";

export const mapPieceToTypeNeed = (request: {
  readonly engine: EngineId;
  readonly settings: PieceSettings;
}): TypeNeed => {
  const { rule, pluginNamespace, types } = request.settings;
  if (request.engine === "walker") return types === "read" ? "needs-types" : "needs-no-types";
  return request.engine === "oxlint" && pluginNamespace === undefined && typeof rule === "string"
    ? mapRuleToTypeNeed(rule)
    : "needs-no-types";
};
