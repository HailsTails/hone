import { assert, describe, expect, it, vi } from "vitest";

import type { PackageLocationPort } from "../../../../node/modules/package-location-port.ts";
import { RULE_WITHOUT_SOURCE } from "../pieces/rule-without-source.ts";
import { createReusedRuleSourcesPort, type ReusedRuleModules } from "./reused-rule-sources.ts";

describe("createReusedRuleSourcesPort", () => {
  it("reads neither package when no source is asked for, so every reused rule reports nothing", async () => {
    const eslintRules = vi.fn<ReusedRuleModules["eslintRules"]>();
    const typescriptEslintPlugin = vi.fn<ReusedRuleModules["typescriptEslintPlugin"]>();
    const locate = vi.fn<PackageLocationPort["locate"]>();
    const port = createReusedRuleSourcesPort({
      location: { installRoot: "/repo/tools/hone", installForm: "package", locate },
      modules: { eslintRules, typescriptEslintPlugin },
    });

    const read = await port.read({ sources: [] });

    assert(read.outcome === "ok", "the sources are read");
    const core = read.value.read({ reuses: "eslint", rule: "no-param-reassign" });
    const typescript = read.value.read({ reuses: "typescript-eslint", rule: "max-params" });

    expect({
      core,
      typescript,
      located: locate.mock.calls,
      loaded: [eslintRules.mock.calls, typescriptEslintPlugin.mock.calls],
    }).toEqual({
      core: { outcome: "ok", value: RULE_WITHOUT_SOURCE },
      typescript: { outcome: "ok", value: RULE_WITHOUT_SOURCE },
      located: [],
      loaded: [[], []],
    });
  });

  it("reads typescript-eslint's rules from the installed plugin when it is asked for", async () => {
    const maxParams = { meta: { type: "suggestion" }, create: () => ({}) };
    const port = createReusedRuleSourcesPort({
      location: {
        installRoot: "/repo/tools/hone",
        installForm: "package",
        locate: () => ({
          outcome: "ok",
          value: "/repo/node_modules/@typescript-eslint/eslint-plugin/dist/index.js",
        }),
      },
      modules: {
        eslintRules: vi.fn<ReusedRuleModules["eslintRules"]>(),
        typescriptEslintPlugin: vi
          .fn<ReusedRuleModules["typescriptEslintPlugin"]>()
          .mockResolvedValue({
            default: { meta: { version: "8.73.0" }, rules: { "max-params": maxParams } },
          }),
      },
    });

    const read = await port.read({ sources: ["typescript-eslint"] });

    assert(read.outcome === "ok", "the sources are read");
    const rule = read.value.read({ reuses: "typescript-eslint", rule: "max-params" });

    expect(rule).toEqual({
      outcome: "ok",
      value: { meta: { type: "suggestion" }, create: expect.any(Function) },
    });
  });

  it("reads ESLint's core rules from Hone's own module when they are asked for", async () => {
    const noParamReassign = { meta: { type: "suggestion" }, create: () => ({}) };
    const port = createReusedRuleSourcesPort({
      location: {
        installRoot: "/repo/tools/hone",
        installForm: "package",
        locate: vi.fn<PackageLocationPort["locate"]>(),
      },
      modules: {
        eslintRules: vi
          .fn<ReusedRuleModules["eslintRules"]>()
          .mockResolvedValue({ rules: { "no-param-reassign": noParamReassign } }),
        typescriptEslintPlugin: vi.fn<ReusedRuleModules["typescriptEslintPlugin"]>(),
      },
    });

    const read = await port.read({ sources: ["eslint"] });

    assert(read.outcome === "ok", "the sources are read");
    const rule = read.value.read({ reuses: "eslint", rule: "no-param-reassign" });

    expect(rule).toEqual({
      outcome: "ok",
      value: { meta: { type: "suggestion" }, create: expect.any(Function) },
    });
  });

  it("fails naming the plugin as not installed when typescript-eslint is asked for and does not resolve", async () => {
    const port = createReusedRuleSourcesPort({
      location: {
        installRoot: "/repo/tools/hone",
        installForm: "package",
        locate: vi.fn<PackageLocationPort["locate"]>().mockThrow({
          code: "ERR_MODULE_NOT_FOUND",
          message:
            "Cannot find package '@typescript-eslint/eslint-plugin' imported from /repo/x.ts",
        }),
      },
      modules: {
        eslintRules: vi.fn<ReusedRuleModules["eslintRules"]>(),
        typescriptEslintPlugin: vi.fn<ReusedRuleModules["typescriptEslintPlugin"]>(),
      },
    });

    const read = await port.read({ sources: ["typescript-eslint"] });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "@typescript-eslint/eslint-plugin",
            peer: "optional",
            supported: "^8.73.0",
            found: "not installed",
          },
        ],
      },
    });
  });

  it("fails naming the installed plugin's version when it is outside the supported range", async () => {
    const port = createReusedRuleSourcesPort({
      location: {
        installRoot: "/repo/tools/hone",
        installForm: "package",
        locate: () => ({
          outcome: "ok",
          value: "/repo/node_modules/@typescript-eslint/eslint-plugin/dist/index.js",
        }),
      },
      modules: {
        eslintRules: vi.fn<ReusedRuleModules["eslintRules"]>(),
        typescriptEslintPlugin: vi
          .fn<ReusedRuleModules["typescriptEslintPlugin"]>()
          .mockResolvedValue({ default: { meta: { version: "7.18.0" }, rules: {} } }),
      },
    });

    const read = await port.read({ sources: ["typescript-eslint"] });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "@typescript-eslint/eslint-plugin",
            peer: "optional",
            supported: "^8.73.0",
            found: "7.18.0",
          },
        ],
      },
    });
  });
});
