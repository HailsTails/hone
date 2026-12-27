import { describe, expect, it } from "vitest";

import { readDocumentFields } from "../../../content-files/document-fields.ts";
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
    const read = readDocumentFields({
      schema: eslintPieceSettingsSchema,
      document: { ...settings, pluginModule },
    });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["pluginModule"],
          refusal: { kind: "text-misformed", form: "piece-module" },
        },
      ],
    });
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
      path: ["reusesByEdition", "3"],
      refusal: {
        kind: "value-not-allowed",
        allowed: ["eslint", "typescript-eslint", "typescript-eslint-extended"],
      },
    },
    {
      name: "a key that is not an edition",
      reusesByEdition: { third: "typescript-eslint" },
      path: ["reusesByEdition", "third"],
      refusal: { kind: "text-misformed", form: "edition" },
    },
  ])("refuses sources by edition naming $name", ({ reusesByEdition, path, refusal }) => {
    const reusing = { pluginNamespace: "hone", rule: "naming-convention", reuses: "eslint" };

    const read = readDocumentFields({
      schema: eslintPieceSettingsSchema,
      document: { ...reusing, reusesByEdition },
    });

    expect(read).toEqual({
      outcome: "failed",
      error: [{ kind: "field-refused", path, refusal }],
    });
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
      const read = readDocumentFields({
        schema: eslintPieceSettingsSchema,
        document: { ...settings, pluginModule },
      });

      expect(read).toEqual({
        outcome: "failed",
        error: [
          {
            kind: "field-refused",
            path: ["pluginModule"],
            refusal: { kind: "text-misformed", form: "piece-module" },
          },
        ],
      });
    },
  );

  it("refuses a audit piece's module key as an unknown key", () => {
    const read = readDocumentFields({
      schema: eslintPieceSettingsSchema,
      document: { ...settings, module: "class-syntax.ts" },
    });

    expect(read).toEqual({
      outcome: "failed",
      error: [{ kind: "field-refused", path: ["module"], refusal: { kind: "key-not-allowed" } }],
    });
  });

  it("refuses settings with no rule, at the rule key", () => {
    const read = readDocumentFields({
      schema: eslintPieceSettingsSchema,
      document: {
        pluginNamespace: "hone",
        pluginModule: "cd14/cd14.eslint-plugin.ts",
      },
    });

    expect(read).toEqual({
      outcome: "failed",
      error: [{ kind: "field-refused", path: ["rule"], refusal: { kind: "missing" } }],
    });
  });

  it.each([
    { field: "pluginNamespace", text: "Hone", form: "catalogue-name" },
    { field: "authoredCheck", text: "class-keyword", form: "check-address" },
  ])("refuses the $field $text, as not a $form", ({ field, text, form }) => {
    const read = readDocumentFields({
      schema: eslintPieceSettingsSchema,
      document: { ...settings, [field]: text },
    });

    expect(read).toEqual({
      outcome: "failed",
      error: [{ kind: "field-refused", path: [field], refusal: { kind: "text-misformed", form } }],
    });
  });

  it("refuses a plugin namespace that is not a string, at the pluginNamespace key", () => {
    const read = readDocumentFields({
      schema: eslintPieceSettingsSchema,
      document: { ...settings, pluginNamespace: 14 },
    });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["pluginNamespace"],
          refusal: { kind: "wrong-type", type: "string" },
        },
      ],
    });
  });
});
