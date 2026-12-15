import { describe, expect, it } from "vitest";

import { loadInstalledTypescript } from "../../../../protocol/toolchain/typescript-peer-requirement.ts";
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
    const parser = await eslint9ToolchainModules.typescriptParser();

    expect(parser.version).toBe("8.58.0");
  });

  it("gives the typescript-eslint plugin at the oldest release Hone supports", async () => {
    const plugin = await eslint9ToolchainModules.typescriptEslintPlugin();

    expect(plugin.default.meta.version).toBe("8.58.0");
  });

  it("loads the installed typescript through the shared typescript loader", () => {
    const loader = eslint9ToolchainModules.typescript;

    expect(loader).toBe(loadInstalledTypescript);
  });
});
