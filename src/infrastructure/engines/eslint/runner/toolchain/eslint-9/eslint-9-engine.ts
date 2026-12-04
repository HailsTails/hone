import * as eslint9 from "eslint-9";
import { builtinRules } from "eslint-9/use-at-your-own-risk";

import { defaultEslintToolchainModules, type EslintToolchainModules } from "../eslint-toolchain.ts";

export const eslint9ToolchainModules: EslintToolchainModules = {
  ...defaultEslintToolchainModules,
  eslint: () => Promise.resolve(eslint9),
  eslintRules: () => Promise.resolve({ rules: Object.fromEntries(builtinRules) }),
};
