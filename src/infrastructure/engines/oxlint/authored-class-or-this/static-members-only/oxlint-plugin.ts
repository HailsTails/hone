import { reusedTypescriptEslintRules } from "../../runner/toolchain/reused-typescript-eslint-rules.ts";

export default {
  meta: { name: "hone-static-members-only", version: "0.0.0-local" },
  rules: { "no-extraneous-class": reusedTypescriptEslintRules.rules["no-extraneous-class"] },
};
