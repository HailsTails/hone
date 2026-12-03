import { describe, expect, it, vi } from "vitest";

import type { ReusedRuleModules } from "../toolchain/reused-rule-sources.ts";
import type { ReadPluginChecks } from "./installed-plugin.ts";
import { createInstalledPlugin } from "./installed-plugin.ts";

describe("createInstalledPlugin", () => {
  it("still lists every rule when typescript-eslint is not installed", async () => {
    const notInstalled: NodeJS.ErrnoException = new Error(
      "Cannot find package '@typescript-eslint/eslint-plugin' imported from /repo/x.ts",
    );
    notInstalled.code = "ERR_MODULE_NOT_FOUND";
    const createsNoVisitor = () => ({});
    const modules = {
      eslintRules: () =>
        Promise.resolve({
          rules: {
            "no-restricted-syntax": { meta: { type: "suggestion" }, create: createsNoVisitor },
            "no-param-reassign": { meta: { type: "suggestion" }, create: createsNoVisitor },
          },
        }),
      typescriptEslintPlugin: vi
        .fn<ReusedRuleModules["typescriptEslintPlugin"]>()
        .mockRejectedValue(notInstalled),
    };
    const moduleUrl = new URL("../../../../../eslint-plugin.ts", import.meta.url).href;

    const readChecks = vi.fn<ReadPluginChecks>().mockReturnValue({
      outcome: "ok",
      value: [
        {
          name: "class-keyword",
          symptom: {
            name: "authored-class-or-this",
            title: "Authored class or this",
            ruleSet: "hone",
          },
          engines: [{ name: "eslint" }],
        },
        {
          name: "static-members-only",
          symptom: {
            name: "authored-class-or-this",
            title: "Authored class or this",
            ruleSet: "hone",
          },
          engines: [{ name: "eslint" }],
        },
      ],
    });

    const built = await createInstalledPlugin({ moduleUrl, modules, readChecks });

    expect(built).toEqual({
      outcome: "ok",
      value: {
        meta: { name: "@hailstails/hone/eslint-plugin", version: "0.0.0-local" },
        rules: {
          "authored-class-or-this#class-keyword": expect.anything(),
          "authored-class-or-this#static-members-only": expect.anything(),
        },
      },
    });
  });

  it("fails to build, with the load failure, when typescript-eslint is installed but cannot be loaded", async () => {
    const createsNoVisitor = () => ({});
    const modules = {
      eslintRules: () =>
        Promise.resolve({
          rules: {
            "no-restricted-syntax": { meta: { type: "suggestion" }, create: createsNoVisitor },
            "no-param-reassign": { meta: { type: "suggestion" }, create: createsNoVisitor },
          },
        }),
      typescriptEslintPlugin: vi
        .fn<ReusedRuleModules["typescriptEslintPlugin"]>()
        .mockRejectedValue(new Error("Unexpected token 'export'")),
    };
    const moduleUrl = new URL("../../../../../eslint-plugin.ts", import.meta.url).href;

    const readChecks = vi.fn<ReadPluginChecks>().mockReturnValue({ outcome: "ok", value: [] });

    const built = await createInstalledPlugin({ moduleUrl, modules, readChecks });

    expect(built).toEqual({
      outcome: "failed",
      error:
        "load failure: engine-failed eslint toolchain-unavailable @typescript-eslint/eslint-plugin found unloadable: Unexpected token 'export', supported ^8.73.0: add a supported version to the devDependencies of the repository root",
    });
  });
});
