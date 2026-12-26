import { reusedTypescriptEslintRules } from "./infrastructure/engines/oxlint/runner/toolchain/reused-typescript-eslint-rules.ts";
import {
  createExtendedNamingRule,
  type NamingRule,
} from "./infrastructure/engines/protocol/naming-extension/naming-extension.ts";

const rule = reusedTypescriptEslintRules.rules["naming-convention"];

const rules: { readonly rules: { readonly "naming-convention"?: NamingRule } } = {
  rules: rule === undefined ? {} : { "naming-convention": createExtendedNamingRule({ rule }) },
};

export default rules;
