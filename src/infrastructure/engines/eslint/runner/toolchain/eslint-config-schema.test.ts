import { assert, describe, expect, it } from "vitest";

import { resolvedConfigSchema, ruleStateOf } from "./eslint-config-schema.ts";

const PARSER = { parseForESLint: () => ({}) };

const LANGUAGE = { fileType: "text" };

const PLUGIN = { rules: {} };

const RESOLVED_WITH_OBJECTS = {
  languageOptions: { parser: PARSER, ecmaVersion: 2026 },
  language: LANGUAGE,
  processor: "p/markdown",
  plugins: { p: PLUGIN },
};

describe("resolvedConfigSchema", () => {
  it("accepts a file's configuration whose rules are severity-first tuples", () => {
    const enabledFile = { rules: { "p/r": [2], "no-console": [1, {}] } };

    const parsed = resolvedConfigSchema.safeParse(enabledFile);

    expect(parsed).toEqual({
      success: true,
      data: { rules: { "p/r": [2], "no-console": [1, {}] } },
    });
  });

  it("accepts a file's configuration turning a rule off at severity 0", () => {
    const carvedFile = { rules: { "p/r": [0], "no-console": [1, {}] } };

    const parsed = resolvedConfigSchema.safeParse(carvedFile);

    expect(parsed).toEqual({
      success: true,
      data: { rules: { "p/r": [0], "no-console": [1, {}] } },
    });
  });

  it("accepts the undefined configuration of an ignored file", () => {
    const parsed = resolvedConfigSchema.safeParse(undefined);

    expect(parsed).toEqual({ success: true, data: undefined });
  });

  it("accepts a configuration with no rules key", () => {
    const parsed = resolvedConfigSchema.safeParse({ language: "js/js" });

    expect(parsed).toEqual({
      success: true,
      data: { language: "js/js" },
    });
  });

  it("keeps the configuration keys beside rules", () => {
    const parsed = resolvedConfigSchema.safeParse({
      settings: { team: "platform" },
      rules: { "p/r": [2] },
    });

    expect(parsed).toEqual({
      success: true,
      data: { settings: { team: "platform" }, rules: { "p/r": [2] } },
    });
  });

  it.each([
    { label: "a word severity", entry: ["error"] },
    { label: "severity 3", entry: [3] },
    { label: "an empty entry", entry: [] },
    { label: "a bare severity", entry: 2 },
  ])("refuses a rule entry holding $label", ({ entry }) => {
    const parsed = resolvedConfigSchema.safeParse({ rules: { "p/r": entry } });

    expect(parsed.success).toBe(false);
  });

  it("accepts the parser, language, processor and plugins ESLint resolved for a file", () => {
    const parsed = resolvedConfigSchema.safeParse(RESOLVED_WITH_OBJECTS);

    expect(parsed).toEqual({
      success: true,
      data: RESOLVED_WITH_OBJECTS,
    });
  });

  it("keeps the very parser object ESLint resolved", () => {
    const config = resolvedConfigSchema.parse(RESOLVED_WITH_OBJECTS);
    assert.isDefined(config);
    assert.isDefined(config.languageOptions);

    expect(config.languageOptions.parser).toBe(PARSER);
  });

  it("keeps the very language object ESLint resolved", () => {
    const config = resolvedConfigSchema.parse(RESOLVED_WITH_OBJECTS);
    assert.isDefined(config);

    expect(config.language).toBe(LANGUAGE);
  });

  it("keeps the very plugin object ESLint resolved for each namespace", () => {
    const config = resolvedConfigSchema.parse(RESOLVED_WITH_OBJECTS);
    assert.isDefined(config);
    assert.isDefined(config.plugins);

    expect(config.plugins["p"]).toBe(PLUGIN);
  });

  it("refuses plugins that are not keyed by namespace", () => {
    const parsed = resolvedConfigSchema.safeParse({ plugins: ["p"] });

    expect(parsed.success).toBe(false);
  });

  it("refuses a null configuration", () => {
    const parsed = resolvedConfigSchema.safeParse(null);

    expect(parsed.success).toBe(false);
  });
});

describe("ruleStateOf", () => {
  it("reads a rule configured at error as configured at severity 2 with no options", () => {
    const state = ruleStateOf({
      resolved: { rules: { "p/r": [2], "no-console": [1, {}] } },
      ruleId: "p/r",
    });

    expect(state).toEqual({
      state: "configured",
      severity: 2,
      options: [],
    });
  });

  it("reads a rule configured at warn with options as configured at severity 1, keeping its options", () => {
    const state = ruleStateOf({
      resolved: { rules: { "p/r": [2], "no-console": [1, {}] } },
      ruleId: "no-console",
    });

    expect(state).toEqual({ state: "configured", severity: 1, options: [{}] });
  });

  it("keeps every option after the severity in order", () => {
    const state = ruleStateOf({
      resolved: { rules: { "p/r": [2, "always", { max: 2 }] } },
      ruleId: "p/r",
    });

    expect(state).toEqual({ state: "configured", severity: 2, options: ["always", { max: 2 }] });
  });

  it("reads a rule turned off for the file as configured at severity 0", () => {
    const state = ruleStateOf({
      resolved: { rules: { "p/r": [0], "no-console": [1, {}] } },
      ruleId: "p/r",
    });

    expect(state).toEqual({
      state: "configured",
      severity: 0,
      options: [],
    });
  });

  it("reads a rule absent from the file's rules as rule-absent", () => {
    const state = ruleStateOf({ resolved: { rules: { "no-console": [1, {}] } }, ruleId: "p/r" });

    expect(state).toEqual({
      state: "rule-absent",
    });
  });

  it("reads a configuration with no rules key as rule-absent", () => {
    const state = ruleStateOf({ resolved: {}, ruleId: "p/r" });

    expect(state).toEqual({ state: "rule-absent" });
  });

  it("reads the undefined configuration of an ignored or unconfigured file as file-ignored", () => {
    const state = ruleStateOf({ resolved: undefined, ruleId: "p/r" });

    expect(state).toEqual({ state: "file-ignored" });
  });
});
