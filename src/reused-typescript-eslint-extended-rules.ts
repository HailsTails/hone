import { reusedTypescriptEslintRules } from "./infrastructure/engines/oxlint/runner/toolchain/reused-typescript-eslint-rules.ts";
import {
  createExtendedNamingRule,
  type NamingRule,
} from "./infrastructure/engines/protocol/naming-extension/naming-extension.ts";

const rules: { readonly rules: { readonly "naming-convention": NamingRule } } = {
  rules: {
    "naming-convention": createExtendedNamingRule({
      rule: reusedTypescriptEslintRules.rules["naming-convention"],
    }),
  },
};

export default rules;
