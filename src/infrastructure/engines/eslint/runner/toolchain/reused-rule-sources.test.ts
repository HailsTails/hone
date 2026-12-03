import { describe, expect, it, vi } from "vitest";

import type { PackageLocationPort } from "../../../../node/modules/package-location-port.ts";
import {
  readInstalledReusedRules,
  readReusedRuleSources,
  type ReusedRuleModules,
} from "./reused-rule-sources.ts";

const INSTALL_ROOT = "/repo/tools/hone";

const createsNoVisitor = () => ({});

const ESLINT_RULES = {
  rules: { "no-param-reassign": { meta: { type: "suggestion" }, create: createsNoVisitor } },
};

describe("readReusedRuleSources", () => {
  it("reads only the sources asked for, never locating or loading the plugin otherwise", async () => {
    const locate = vi.fn<PackageLocationPort["locate"]>();
    const typescriptEslintPlugin = vi.fn<ReusedRuleModules["typescriptEslintPlugin"]>();

    const read = await readReusedRuleSources({
      location: { installRoot: INSTALL_ROOT, installForm: "package", locate },
      eslintRules: ESLINT_RULES,
      typescriptEslintPlugin,
      sources: ["eslint"],
    });

    expect({ read, located: locate.mock.calls, loaded: typescriptEslintPlugin.mock.calls }).toEqual(
      {
        read: {
          outcome: "ok",
          value: {
            states: {
              eslint: {
                state: "read",
                rules: new Map([["no-param-reassign", ESLINT_RULES.rules["no-param-reassign"]]]),
              },
              "typescript-eslint": { state: "unread" },
            },
            rules: { read: expect.any(Function) },
          },
        },
        located: [],
        loaded: [],
      },
    );
  });

  it("reads the plugin's rules when it is installed in a supported version", async () => {
    const maxParams = { meta: { type: "problem" }, create: createsNoVisitor };

    const read = await readReusedRuleSources({
      location: {
        installRoot: INSTALL_ROOT,
        installForm: "package",
        locate: () => ({ outcome: "ok", value: "/repo/node_modules/plugin/index.js" }),
      },
      eslintRules: ESLINT_RULES,
      typescriptEslintPlugin: () =>
        Promise.resolve({
          default: {
            meta: { name: "@typescript-eslint/eslint-plugin", version: "8.73.0" },
            rules: { "max-params": maxParams },
          },
        }),
      sources: ["typescript-eslint"],
    });

    expect(read).toMatchObject({
      outcome: "ok",
      value: {
        states: {
          eslint: { state: "unread" },
          "typescript-eslint": { state: "read", rules: new Map([["max-params", maxParams]]) },
        },
      },
    });
  });

  it("names the plugin as unavailable, with what was found, when its version is unsupported", async () => {
    const read = await readReusedRuleSources({
      location: {
        installRoot: INSTALL_ROOT,
        installForm: "package",
        locate: () => ({ outcome: "ok", value: "/repo/node_modules/plugin/index.js" }),
      },
      eslintRules: ESLINT_RULES,
      typescriptEslintPlugin: () =>
        Promise.resolve({
          default: {
            meta: { name: "@typescript-eslint/eslint-plugin", version: "7.18.0" },
            rules: {},
          },
        }),
      sources: ["typescript-eslint"],
    });

    expect(read).toMatchObject({
      outcome: "ok",
      value: {
        states: {
          "typescript-eslint": {
            state: "unavailable",
            peers: [
              {
                packageName: "@typescript-eslint/eslint-plugin",
                peer: "optional",
                supported: "^8.73.0",
                found: "7.18.0",
              },
            ],
          },
        },
      },
    });
  });

  it("fails as toolchain-shadowed when the plugin resolves from inside the core install", async () => {
    const read = await readReusedRuleSources({
      location: {
        installRoot: INSTALL_ROOT,
        installForm: "package",
        locate: () => ({
          outcome: "ok",
          value: `${INSTALL_ROOT}/node_modules/@typescript-eslint/eslint-plugin/dist/index.js`,
        }),
      },
      eslintRules: ESLINT_RULES,
      typescriptEslintPlugin: vi.fn<ReusedRuleModules["typescriptEslintPlugin"]>(),
      sources: ["typescript-eslint"],
    });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-shadowed",
        packageName: "@typescript-eslint/eslint-plugin",
        location: `${INSTALL_ROOT}/node_modules/@typescript-eslint/eslint-plugin/dist/index.js`,
        installRoot: INSTALL_ROOT,
      },
    });
  });
});

describe("readInstalledReusedRules", () => {
  it("reads a core rule from the ESLint rules and a typescript-eslint rule from the plugin", async () => {
    const rules = await readInstalledReusedRules({
      eslintRules: () => Promise.resolve(ESLINT_RULES),
      typescriptEslintPlugin: () =>
        Promise.resolve({
          default: {
            meta: { name: "@typescript-eslint/eslint-plugin", version: "8.73.0" },
            rules: { "max-params": { meta: { type: "problem" }, create: createsNoVisitor } },
          },
        }),
    });

    const read = [
      rules.read({ reuses: "eslint", rule: "no-param-reassign" }),
      rules.read({ reuses: "typescript-eslint", rule: "max-params" }),
    ];

    expect(read).toEqual([
      { outcome: "ok", value: { meta: { type: "suggestion" }, create: expect.any(Function) } },
      { outcome: "ok", value: { meta: { type: "problem" }, create: expect.any(Function) } },
    ]);
  });
});
