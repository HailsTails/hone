import typescriptEslintPlugin from "@typescript-eslint/eslint-plugin";

import type { ReusedRulesPlugin } from "./reused-rules-plugin.ts";

export const reusedTypescriptEslintRules: ReusedRulesPlugin = {
  rules: typescriptEslintPlugin.rules,
};
