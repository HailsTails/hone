import type { CheckSettingDeclarations } from "../../rule-set/rule-set-types.ts";
import type { JsonSettingValues } from "../check-settings/json-setting-values.ts";

export const createDefaultClauseSettings = (request: {
  readonly declarations: CheckSettingDeclarations;
}): JsonSettingValues =>
  Object.fromEntries(
    Object.entries(request.declarations).map(([key, declaration]) => [key, declaration.default]),
  );
