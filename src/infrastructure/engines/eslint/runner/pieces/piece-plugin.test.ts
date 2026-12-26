import { describe, expect, it, vi } from "vitest";

import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import { mapPiecePluginFailureToText, readPiecePlugin } from "./piece-plugin.ts";
import type { PieceRule, ReusedRulePort } from "./reused-rule-port.ts";

const createsNoVisitor = () => ({});

const POSIX_PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

const PIECE_ROOT = "/install/src/infrastructure/engines/eslint/untyped-value/explicit-any";

describe("readPiecePlugin", () => {
  it("loads the plugin module a piece names from beside the piece", async () => {
    const plugin = {
      rules: { "implicit-any-let": { meta: { type: "problem" }, create: createsNoVisitor } },
    };
    const load = vi
      .fn<ModuleLoaderPort["load"]>()
      .mockResolvedValue({ outcome: "ok", value: { default: plugin } });
    const reusedRead = vi.fn<ReusedRulePort["read"]>();

    const read = await readPiecePlugin({
      settings: {
        pluginNamespace: "hone-cd1",
        pluginModule: "implicit-any-let.ts",
        rule: "implicit-any-let",
      },
      pieceRoot: PIECE_ROOT,
      path: POSIX_PATH,
      modules: { load },
      reusedRules: { read: reusedRead },
    });

    expect(read).toEqual({
      outcome: "ok",
      value: {
        rules: {
          "implicit-any-let": { meta: { type: "problem" }, create: expect.any(Function) },
        },
      },
    });
    expect(load.mock.calls).toEqual([
      [
        {
          path: "/install/src/infrastructure/engines/eslint/untyped-value/explicit-any/implicit-any-let.ts",
        },
      ],
    ]);
    expect(reusedRead).not.toHaveBeenCalled();
  });

  it("takes the rule a piece reuses from the loaded toolchain, under the rule's own name", async () => {
    const reusedRule: PieceRule = { meta: { type: "suggestion" }, create: createsNoVisitor };
    const reusedRead = vi
      .fn<ReusedRulePort["read"]>()
      .mockReturnValue({ outcome: "ok", value: reusedRule });
    const load = vi.fn<ModuleLoaderPort["load"]>();

    const read = await readPiecePlugin({
      settings: {
        pluginNamespace: "hone-cd1",
        reuses: "typescript-eslint",
        rule: "no-explicit-any",
      },
      pieceRoot: PIECE_ROOT,
      path: POSIX_PATH,
      modules: { load },
      reusedRules: { read: reusedRead },
    });

    expect(read).toEqual({ outcome: "ok", value: { rules: { "no-explicit-any": reusedRule } } });
    expect(reusedRead.mock.calls).toEqual([
      [{ reuses: "typescript-eslint", rule: "no-explicit-any" }],
    ]);
    expect(load).not.toHaveBeenCalled();
  });

  it("fails naming the rule the toolchain does not hold", async () => {
    const reusedRead = vi.fn<ReusedRulePort["read"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "rule-missing", reuses: "eslint", rule: "no-such-rule" },
    });

    const read = await readPiecePlugin({
      settings: { pluginNamespace: "hone-cd44", reuses: "eslint", rule: "no-such-rule" },
      pieceRoot: PIECE_ROOT,
      path: POSIX_PATH,
      modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
      reusedRules: { read: reusedRead },
    });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "rule-missing", reuses: "eslint", rule: "no-such-rule" },
    });
  });

  it("fails naming a plugin module that cannot be loaded", async () => {
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "module-unloadable",
        path: "/install/src/infrastructure/engines/eslint/untyped-value/explicit-any/plugin.ts",
        detail: "SyntaxError",
      },
    });

    const read = await readPiecePlugin({
      settings: {
        pluginNamespace: "hone-cd1",
        pluginModule: "plugin.ts",
        rule: "implicit-any-let",
      },
      pieceRoot: PIECE_ROOT,
      path: POSIX_PATH,
      modules: { load },
      reusedRules: { read: vi.fn<ReusedRulePort["read"]>() },
    });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "plugin-unloadable",
        path: "/install/src/infrastructure/engines/eslint/untyped-value/explicit-any/plugin.ts",
        detail: "SyntaxError",
      },
    });
  });

  it("fails naming a plugin module whose default export is not an ESLint plugin", async () => {
    const load = vi
      .fn<ModuleLoaderPort["load"]>()
      .mockResolvedValue({ outcome: "ok", value: { default: { rules: "none" } } });

    const read = await readPiecePlugin({
      settings: {
        pluginNamespace: "hone-cd1",
        pluginModule: "plugin.ts",
        rule: "implicit-any-let",
      },
      pieceRoot: PIECE_ROOT,
      path: POSIX_PATH,
      modules: { load },
      reusedRules: { read: vi.fn<ReusedRulePort["read"]>() },
    });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "plugin-invalid",
        pluginModule: "plugin.ts",
        detail: "✖ Invalid input: expected record, received string\n  → at default.rules",
      },
    });
  });
});

describe("mapPiecePluginFailureToText", () => {
  it.each([
    {
      failure: {
        kind: "plugin-unloadable",
        path: "/install/plugin.ts",
        detail: "SyntaxError",
      },
      text: "the plugin module /install/plugin.ts cannot be loaded: SyntaxError",
    },
    {
      failure: {
        kind: "plugin-invalid",
        pluginModule: "plugin.ts",
        detail: "rules: expected record",
      },
      text: "the plugin module plugin.ts is not an ESLint plugin: rules: expected record",
    },
    {
      failure: { kind: "source-unread", reuses: "typescript-eslint", rule: "max-params" },
      text: "the reused rule max-params needs typescript-eslint, which this run did not read",
    },
    {
      failure: { kind: "rule-missing", reuses: "eslint", rule: "no-such-rule" },
      text: "the reused rule no-such-rule is not one eslint holds",
    },
    {
      failure: {
        kind: "rule-needs-types",
        reuses: "typescript-eslint",
        rule: "no-floating-promises",
      },
      text: "the reused rule no-floating-promises needs type information, which the eslint engine does not give a rule; if Oxlint has the rule, run the check on the oxlint engine",
    },
  ] as const)("says $failure.kind as $text", ({ failure, text }) => {
    const said = mapPiecePluginFailureToText({ failure });

    expect(said).toBe(text);
  });
});
