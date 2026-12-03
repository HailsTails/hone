import type { ReusedRulesPlugin } from "./infrastructure/engines/eslint/runner/toolchain/reused-rules-plugin.ts";
import { reusedTypescriptEslintRules } from "./infrastructure/engines/eslint/runner/toolchain/reused-typescript-eslint-rules.ts";

const rules: ReusedRulesPlugin = reusedTypescriptEslintRules;

export default rules;
