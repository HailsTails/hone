import { assert, describe, expect, it } from "vitest";

import { resolvedConfigSchema, ruleStateOf } from "./eslint-config-schema.ts";

describe("resolvedConfigSchema", () => {
  it.each([
    {
      label: "a file's configuration whose rules are severity-first tuples",
      config: { rules: { "p/r": [2], "no-console": [1, {}] } },
      kept: { rules: { "p/r": [2], "no-console": [1, {}] } },
    },
    {
      label: "a rule turned off at severity 0",
      config: { rules: { "p/r": [0] } },
      kept: { rules: { "p/r": [0] } },
    },
    {
      label: "a configuration with no rules key",
      config: { language: "js/js" },
      kept: { language: "js/js" },
    },
    {
      label: "the keys beside rules",
      config: { settings: { team: "platform" }, rules: { "p/r": [2] } },
      kept: { settings: { team: "platform" }, rules: { "p/r": [2] } },
    },
    {
      label: "the parser options, language, processor and plugins ESLint resolved for a file",
      config: {
        languageOptions: { ecmaVersion: 2026 },
        language: { fileType: "text" },
        processor: "p/markdown",
        plugins: { p: { rules: {} } },
      },
      kept: {
        languageOptions: { ecmaVersion: 2026 },
        language: { fileType: "text" },
        processor: "p/markdown",
        plugins: { p: { rules: {} } },
      },
    },
  ])("accepts $label", ({ config, kept }) => {
    const resolved = resolvedConfigSchema.safeParse(config);

    expect(resolved).toEqual({ success: true, data: kept });
  });

  it.each([
    { label: "a rule entry holding a word severity", config: { rules: { "p/r": ["error"] } } },
    { label: "a rule entry holding severity 3", config: { rules: { "p/r": [3] } } },
    { label: "an empty rule entry", config: { rules: { "p/r": [] } } },
    { label: "a bare severity as a rule entry", config: { rules: { "p/r": 2 } } },
    { label: "plugins that are not keyed by namespace", config: { plugins: ["p"] } },
    { label: "a null configuration", config: null },
  ])("refuses $label", ({ config }) => {
    const resolved = resolvedConfigSchema.safeParse(config);

    expect(resolved).toEqual({ success: false, error: expect.any(Error) });
  });

  it("keeps the very parser object ESLint resolved", () => {
    const parser = { parseForESLint: () => ({}) };

    const { languageOptions } = resolvedConfigSchema.parse({ languageOptions: { parser } });

    assert(languageOptions !== undefined);
    expect(languageOptions.parser).toBe(parser);
  });

  it("keeps the very language object ESLint resolved", () => {
    const language = { fileType: "text" };

    const resolved = resolvedConfigSchema.parse({ language });

    expect(resolved.language).toBe(language);
  });

  it("keeps the very plugin object ESLint resolved for each namespace", () => {
    const plugin = { rules: {} };

    const { plugins } = resolvedConfigSchema.parse({ plugins: { p: plugin } });

    assert(plugins !== undefined);
    expect(plugins["p"]).toBe(plugin);
  });
});

describe("ruleStateOf", () => {
  it("reads a rule configured at error as configured at severity 2 with no options", () => {
    const ruleState = ruleStateOf({
      resolved: { rules: { "p/r": [2], "no-console": [1, {}] } },
      ruleId: "p/r",
    });

    expect(ruleState).toEqual({
      state: "configured",
      severity: 2,
      options: [],
    });
  });

  it("reads a rule configured at warn with options as configured at severity 1, keeping its options", () => {
    const ruleState = ruleStateOf({
      resolved: { rules: { "p/r": [2], "no-console": [1, {}] } },
      ruleId: "no-console",
    });

    expect(ruleState).toEqual({ state: "configured", severity: 1, options: [{}] });
  });

  it("keeps every option after the severity in order", () => {
    const ruleState = ruleStateOf({
      resolved: { rules: { "p/r": [2, "always", { max: 2 }] } },
      ruleId: "p/r",
    });

    expect(ruleState).toEqual({
      state: "configured",
      severity: 2,
      options: ["always", { max: 2 }],
    });
  });

  it("reads a rule turned off for the file as configured at severity 0", () => {
    const ruleState = ruleStateOf({
      resolved: { rules: { "p/r": [0], "no-console": [1, {}] } },
      ruleId: "p/r",
    });

    expect(ruleState).toEqual({
      state: "configured",
      severity: 0,
      options: [],
    });
  });

  it("reads a rule absent from the file's rules as rule-absent", () => {
    const ruleState = ruleStateOf({
      resolved: { rules: { "no-console": [1, {}] } },
      ruleId: "p/r",
    });

    expect(ruleState).toEqual({
      state: "rule-absent",
    });
  });

  it("reads a configuration with no rules key as rule-absent", () => {
    const ruleState = ruleStateOf({ resolved: {}, ruleId: "p/r" });

    expect(ruleState).toEqual({ state: "rule-absent" });
  });

  it("reads the undefined configuration of an ignored or unconfigured file as file-ignored", () => {
    const ruleState = ruleStateOf({ resolved: undefined, ruleId: "p/r" });

    expect(ruleState).toEqual({ state: "file-ignored" });
  });
});
