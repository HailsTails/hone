import * as eslint9 from "eslint-9";
import { builtinRules } from "eslint-9/use-at-your-own-risk";
import * as typescriptParserFloor from "typescript-eslint-parser-floor";
import * as typescriptEslintPluginFloor from "typescript-eslint-plugin-floor";

import { loadInstalledTypescript } from "../../../../protocol/toolchain/typescript-peer-requirement.ts";
import type { EslintToolchainModules } from "../eslint-toolchain.ts";

export const eslint9ToolchainModules: EslintToolchainModules = {
  eslint: () => Promise.resolve(eslint9),
  eslintRules: () => Promise.resolve({ rules: Object.fromEntries(builtinRules) }),
  typescriptParser: () => Promise.resolve(typescriptParserFloor),
  typescriptEslintPlugin: () => Promise.resolve(typescriptEslintPluginFloor),
  typescript: loadInstalledTypescript,
};
