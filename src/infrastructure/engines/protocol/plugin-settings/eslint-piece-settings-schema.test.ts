import { describe, expect, it } from "vitest";

import { eslintPieceSettingsSchema } from "./eslint-piece-settings-schema.ts";
import { REUSED_RULE_SOURCES } from "./eslint-piece-settings-types.ts";

const settings = {
  pluginNamespace: "hone",
  pluginModule: "cd14/cd14.eslint-plugin.ts",
  rule: "no-class-authoring",
};

describe("eslintPieceSettingsSchema", () => {
  it("rejects explicitly undefined plugin options", () => {
    const declaration = { ...settings, options: undefined };

    const parsed = eslintPieceSettingsSchema.safeParse(declaration);

    expect(parsed.success).toBe(false);
  });

  it("accepts a namespace, a plugin module inside the piece folder ending in .ts, and a rule", () => {
    const parsed = eslintPieceSettingsSchema.safeParse(settings);

    expect(parsed).toEqual({
      success: true,
      data: settings,
    });
  });

  it("accepts a plugin module at the piece folder's root", () => {
    const parsed = eslintPieceSettingsSchema.safeParse({ ...settings, pluginModule: "plugin.ts" });

    expect(parsed).toEqual({ success: true, data: { ...settings, pluginModule: "plugin.ts" } });
  });

  it.each([
    "../x.ts",
    "../x.js",
    "cd14/../../x.ts",
    "./x.ts",
    "cd14//x.ts",
    "/install/x.ts",
    "C:/install/x.ts",
    "cd14\\x.ts",
  ])("refuses the plugin module %s at the pluginModule key", (pluginModule) => {
    const parsed = eslintPieceSettingsSchema.safeParse({ ...settings, pluginModule });

    expect(parsed.error).toHaveProperty("issues", [
      {
        code: "custom",
        message: "not a path inside the piece folder ending in .ts, or .js in a built install",
        path: ["pluginModule"],
      },
    ]);
  });

  it.each(REUSED_RULE_SOURCES)("accepts settings reusing the %s rule source", (reuses) => {
    const reusing = { pluginNamespace: "hone", rule: "no-explicit-any", reuses };

    const parsed = eslintPieceSettingsSchema.safeParse(reusing);

    expect(parsed).toEqual({ success: true, data: reusing });
  });

  it("accepts a reusing piece's sources by edition", () => {
    const reusing = {
      pluginNamespace: "hone",
      rule: "naming-convention",
      reuses: "typescript-eslint",
      reusesByEdition: { "3": "typescript-eslint-extended" },
    };

    const parsed = eslintPieceSettingsSchema.safeParse(reusing);

    expect(parsed).toEqual({
      success: true,
      data: { ...reusing, reusesByEdition: new Map([["3", "typescript-eslint-extended"]]) },
    });
  });

  it.each([
    {
      name: "a source no reuse names",
      reusesByEdition: { "3": "typescript-eslint-wider" },
      issue: {
        code: "invalid_value",
        message:
          'Invalid option: expected one of "eslint"|"typescript-eslint"|"typescript-eslint-extended"',
        path: ["reusesByEdition", "3"],
        values: ["eslint", "typescript-eslint", "typescript-eslint-extended"],
      },
    },
    {
      name: "a key that is not an edition",
      reusesByEdition: { third: "typescript-eslint" },
      issue: {
        code: "custom",
        message: "not an edition: a whole number from 1, written as text",
        path: ["reusesByEdition", "third"],
      },
    },
  ])("refuses sources by edition naming $name", ({ reusesByEdition, issue }) => {
    const reusing = { pluginNamespace: "hone", rule: "naming-convention", reuses: "eslint" };

    const parsed = eslintPieceSettingsSchema.safeParse({ ...reusing, reusesByEdition });

    expect(parsed.error).toHaveProperty("issues", [issue]);
  });

  it("refuses sources by edition on a piece that loads its own plugin module", () => {
    const reusesByEdition = { "3": "typescript-eslint" };

    const parsed = eslintPieceSettingsSchema.safeParse({ ...settings, reusesByEdition });

    expect(parsed.error).toHaveProperty("issues", [
      {
        code: "invalid_type",
        expected: "undefined",
        message: "Invalid input: expected undefined, received object",
        path: ["reusesByEdition"],
      },
    ]);
  });

  it("accepts a plugin module ending in .js, as a built install ships it", () => {
    const parsed = eslintPieceSettingsSchema.safeParse({
      ...settings,
      pluginModule: "cd14/cd14.eslint-plugin.js",
    });

    expect(parsed).toEqual({
      success: true,
      data: { ...settings, pluginModule: "cd14/cd14.eslint-plugin.js" },
    });
  });

  it.each(["cd14/cd14.eslint-plugin.mjs", "cd14/cd14.eslint-plugin.cjs", "cd14/plugin"])(
    "refuses the plugin module %s, which ends in neither .ts nor .js, at the pluginModule key",
    (pluginModule) => {
      const parsed = eslintPieceSettingsSchema.safeParse({ ...settings, pluginModule });

      expect(parsed.error).toHaveProperty("issues", [
        {
          code: "custom",
          message: "not a path inside the piece folder ending in .ts, or .js in a built install",
          path: ["pluginModule"],
        },
      ]);
    },
  );

  it("refuses a audit piece's module key as an unknown key", () => {
    const parsed = eslintPieceSettingsSchema.safeParse({ ...settings, module: "class-syntax.ts" });

    expect(parsed.error).toHaveProperty("issues", [
      {
        code: "unrecognized_keys",
        keys: ["module"],
        path: [],
        message: 'Unrecognized key: "module"',
      },
    ]);
  });

  it("refuses settings with no rule, at the rule key", () => {
    const parsed = eslintPieceSettingsSchema.safeParse({
      pluginNamespace: "hone",
      pluginModule: "cd14/cd14.eslint-plugin.ts",
    });

    expect(parsed.error).toHaveProperty("issues", [
      {
        expected: "string",
        code: "invalid_type",
        path: ["rule"],
        message: "Invalid input: expected string, received undefined",
      },
    ]);
  });

  it("refuses a plugin namespace that is not a string, at the pluginNamespace key", () => {
    const parsed = eslintPieceSettingsSchema.safeParse({ ...settings, pluginNamespace: 14 });

    expect(parsed.error).toHaveProperty("issues", [
      {
        expected: "string",
        code: "invalid_type",
        path: ["pluginNamespace"],
        message: "Invalid input: expected string, received number",
      },
    ]);
  });

  it("refuses a plugin namespace off the namespace shape, at the pluginNamespace key", () => {
    const parsed = eslintPieceSettingsSchema.safeParse({ ...settings, pluginNamespace: "Acme" });

    expect(parsed.error).toHaveProperty("issues", [
      {
        origin: "string",
        code: "invalid_format",
        format: "regex",
        pattern: "/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/",
        path: ["pluginNamespace"],
        message: "Invalid string: must match pattern /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/",
      },
    ]);
  });
});
