import { builtinRules } from "eslint/use-at-your-own-risk";

import type { ReusedRulesPlugin } from "./reused-rules-plugin.ts";

export const createRulesLoadedOnAccess = (request: {
  readonly ruleMap: ReadonlyMap<string, object>;
}): ReusedRulesPlugin => ({
  rules: Object.defineProperties(
    {},
    Object.fromEntries(
      [...request.ruleMap.keys()].map((ruleId) => [
        ruleId,
        { enumerable: true, get: () => request.ruleMap.get(ruleId) },
      ]),
    ),
  ),
});

export const reusedEslintRules: ReusedRulesPlugin = createRulesLoadedOnAccess({
  ruleMap: builtinRules,
});
