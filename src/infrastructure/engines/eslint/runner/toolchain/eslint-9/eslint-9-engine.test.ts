import { describe, expect, it } from "vitest";

import {
  TYPESCRIPT_ESLINT_PARSER_REQUIREMENT,
  TYPESCRIPT_ESLINT_PLUGIN_REQUIREMENT,
} from "../../../../protocol/toolchain/eslint-peer-requirements.ts";
import { defaultEslintToolchainModules } from "../eslint-toolchain.ts";
import { eslint9ToolchainModules } from "./eslint-9-engine.ts";

describe("eslint9ToolchainModules", () => {
  it("gives ESLint 9's own core rules for a piece to reuse, not the default line's", async () => {
    const defaultRules = await defaultEslintToolchainModules.eslintRules();

    const reused = await eslint9ToolchainModules.eslintRules();

    expect(reused.rules["no-param-reassign"]).toEqual(
      expect.objectContaining({ meta: expect.any(Object), create: expect.any(Function) }),
    );
    expect(reused.rules["no-param-reassign"]).not.toBe(defaultRules.rules["no-param-reassign"]);
  });

  it("gives the typescript-eslint parser at the oldest release Hone supports", async () => {
    const [parserLine] = TYPESCRIPT_ESLINT_PARSER_REQUIREMENT.lines;

    const parser = await eslint9ToolchainModules.typescriptParser();

    expect(parser.version).toBe(parserLine.floor);
  });

  it("gives the typescript-eslint plugin at the oldest release Hone supports", async () => {
    const [pluginLine] = TYPESCRIPT_ESLINT_PLUGIN_REQUIREMENT.lines;

    const plugin = await eslint9ToolchainModules.typescriptEslintPlugin();

    expect(plugin.default.meta.version).toBe(pluginLine.floor);
  });
});
