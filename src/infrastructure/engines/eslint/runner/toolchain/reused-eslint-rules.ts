import { builtinRules } from "eslint/use-at-your-own-risk";

import type { ReusedRulesPlugin } from "./reused-rules-plugin.ts";

export const reusedEslintRules: ReusedRulesPlugin = { rules: Object.fromEntries(builtinRules) };
