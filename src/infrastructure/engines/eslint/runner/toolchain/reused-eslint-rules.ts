import { builtinRules } from "eslint/use-at-your-own-risk";

import type { ReusedRulesPlugin } from "./reused-rules-plugin.ts";

export const createRulesLoadedOnAccess = (
  ruleMap: ReadonlyMap<string, object>,
): ReusedRulesPlugin => ({
  rules: Object.defineProperties(
    {},
    Object.fromEntries(
      [...ruleMap.keys()].map((ruleId) => [
        ruleId,
        { enumerable: true, get: () => ruleMap.get(ruleId) },
      ]),
    ),
  ),
});

export const reusedEslintRules: ReusedRulesPlugin = createRulesLoadedOnAccess(builtinRules);
