import type { ClauseSettingDeclarations } from "../../rule-set/rule-set-types.ts";
import type { JsonSettingValues } from "./json-setting-values.ts";

export const defaultClauseSettings = (request: {
  readonly declarations: ClauseSettingDeclarations;
}): JsonSettingValues =>
  Object.fromEntries(
    Object.entries(request.declarations).map(([key, declaration]) => [key, declaration.default]),
  );
