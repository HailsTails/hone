import { reusedEslintRules } from "./infrastructure/engines/eslint/runner/toolchain/reused-eslint-rules.ts";
import type { ReusedRulesPlugin } from "./infrastructure/engines/eslint/runner/toolchain/reused-rules-plugin.ts";

const rules: ReusedRulesPlugin = reusedEslintRules;

export default rules;
