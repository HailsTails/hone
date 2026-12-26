import { assert, describe, expect, it, vi } from "vitest";

import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailures } from "../../../../../domain/runner/runner-failure.ts";
import type { PackageLocationPort } from "../../../../node/modules/package-location-port.ts";
import {
  createDeferredReusedRuleSourcesPort,
  createReusedRuleSourcesPort,
  type ReusedRuleModules,
} from "./reused-rule-sources.ts";

describe("createReusedRuleSourcesPort", () => {
  it("reads neither package when no source is asked for, so every reused rule fails as unread", async () => {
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
      core: {
        outcome: "failed",
        error: { kind: "source-unread", reuses: "eslint", rule: "no-param-reassign" },
      },
      typescript: {
        outcome: "failed",
        error: { kind: "source-unread", reuses: "typescript-eslint", rule: "max-params" },
      },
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

  it("leaves the plugin's rules that no piece reads unloaded", async () => {
    const loadMaxParams = vi
      .fn<() => unknown>()
      .mockReturnValue({ meta: { type: "suggestion" }, create: () => ({}) });
    const loadNoShadow = vi.fn<() => unknown>();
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
            default: {
              meta: { version: "8.73.0" },
              rules: Object.defineProperties(
                {},
                {
                  "max-params": { enumerable: true, get: loadMaxParams },
                  "no-shadow": { enumerable: true, get: loadNoShadow },
                },
              ),
            },
          }),
      },
    });

    const read = await port.read({ sources: ["typescript-eslint"] });

    assert(read.outcome === "ok", "the sources are read");
    const rule = read.value.read({ reuses: "typescript-eslint", rule: "max-params" });

    expect({
      rule,
      maxParams: loadMaxParams.mock.calls,
      noShadow: loadNoShadow.mock.calls,
    }).toEqual({
      rule: {
        outcome: "ok",
        value: { meta: { type: "suggestion" }, create: expect.any(Function) },
      },
      maxParams: [[]],
      noShadow: [],
    });
  });

  it("reads the extended source as typescript-eslint's naming rule listening for the skipped names too", async () => {
    const meta = { type: "suggestion" };
    const fileStart = vi.fn<() => void>();
    const loadMaxParams = vi.fn<() => unknown>();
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
            default: {
              meta: { version: "8.73.0" },
              rules: Object.defineProperties(
                { "naming-convention": { meta, create: () => ({ fileStart }) } },
                { "max-params": { enumerable: true, get: loadMaxParams } },
              ),
            },
          }),
      },
    });

    const read = await port.read({ sources: ["typescript-eslint-extended"] });

    assert(read.outcome === "ok", "the sources are read");
    const naming = read.value.read({
      reuses: "typescript-eslint-extended",
      rule: "naming-convention",
    });
    assert(naming.outcome === "ok", "the naming rule is read");
    const created = naming.value.create({ options: [], report: () => undefined });

    expect({
      meta: naming.value.meta,
      fileStart: typeof created["fileStart"],
      catchClause: typeof created["CatchClause"],
    }).toStrictEqual({ meta, fileStart: "function", catchClause: "function" });
  });

  it("reads only the naming rule from the extended source, and not the plain source beside it", async () => {
    const meta = { type: "suggestion" };
    const fileStart = vi.fn<() => void>();
    const loadMaxParams = vi.fn<() => unknown>();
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
            default: {
              meta: { version: "8.73.0" },
              rules: Object.defineProperties(
                { "naming-convention": { meta, create: () => ({ fileStart }) } },
                { "max-params": { enumerable: true, get: loadMaxParams } },
              ),
            },
          }),
      },
    });

    const read = await port.read({ sources: ["typescript-eslint-extended"] });

    assert(read.outcome === "ok", "the sources are read");
    const plain = read.value.read({ reuses: "typescript-eslint", rule: "naming-convention" });
    const other = read.value.read({ reuses: "typescript-eslint-extended", rule: "max-params" });

    expect({ plain, other, maxParams: loadMaxParams.mock.calls }).toEqual({
      plain: {
        outcome: "failed",
        error: { kind: "source-unread", reuses: "typescript-eslint", rule: "naming-convention" },
      },
      other: {
        outcome: "failed",
        error: { kind: "rule-missing", reuses: "typescript-eslint-extended", rule: "max-params" },
      },
      maxParams: [],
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
      error: [
        {
          kind: "toolchain-unavailable",
          peers: [
            {
              packageName: "@typescript-eslint/eslint-plugin",
              peer: "optional",
              supported: "^8.58.0",
              found: { state: "not-installed" },
            },
          ],
        },
      ],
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
      error: [
        {
          kind: "toolchain-unavailable",
          peers: [
            {
              packageName: "@typescript-eslint/eslint-plugin",
              peer: "optional",
              supported: "^8.58.0",
              found: { state: "installed", version: "7.18.0" },
            },
          ],
        },
      ],
    });
  });
});

describe("createReusedRuleSourcesPort's readPeers", () => {
  it("fails naming the plugin as not installed when typescript-eslint is asked for and cannot be located", async () => {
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

    const peers = await port.readPeers({ sources: ["typescript-eslint"] });

    expect(peers).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "toolchain-unavailable",
          peers: [
            {
              packageName: "@typescript-eslint/eslint-plugin",
              peer: "optional",
              supported: "^8.58.0",
              found: { state: "not-installed" },
            },
          ],
        },
      ],
    });
  });

  it("locates the plugin once when both of its sources are asked for", async () => {
    const locate = vi.fn<PackageLocationPort["locate"]>().mockReturnValue({
      outcome: "ok",
      value: "/repo/node_modules/@typescript-eslint/eslint-plugin/dist/index.js",
    });
    const port = createReusedRuleSourcesPort({
      location: { installRoot: "/repo/tools/hone", installForm: "package", locate },
      modules: {
        eslintRules: vi.fn<ReusedRuleModules["eslintRules"]>(),
        typescriptEslintPlugin: vi.fn<ReusedRuleModules["typescriptEslintPlugin"]>(),
      },
    });

    const peers = await port.readPeers({
      sources: ["typescript-eslint", "typescript-eslint-extended"],
    });

    expect({ peers, located: locate.mock.calls.length }).toEqual({
      peers: { outcome: "ok", value: null },
      located: 1,
    });
  });

  it.each([
    { asked: "only eslint", sources: ["eslint"] },
    { asked: "no source", sources: [] },
  ] as const)(
    "passes without locating the plugin when $asked is asked for",
    async ({ sources }) => {
      const locate = vi.fn<PackageLocationPort["locate"]>();
      const port = createReusedRuleSourcesPort({
        location: { installRoot: "/repo/tools/hone", installForm: "package", locate },
        modules: {
          eslintRules: vi.fn<ReusedRuleModules["eslintRules"]>(),
          typescriptEslintPlugin: vi.fn<ReusedRuleModules["typescriptEslintPlugin"]>(),
        },
      });

      const peers = await port.readPeers({ sources });

      expect({ peers, located: locate.mock.calls }).toEqual({
        peers: { outcome: "ok", value: null },
        located: [],
      });
    },
  );

  it("passes when the plugin is located, without importing it, even though importing it would throw", async () => {
    const typescriptEslintPlugin = vi
      .fn<ReusedRuleModules["typescriptEslintPlugin"]>()
      .mockRejectedValue(new Error("the plugin throws on import"));
    const port = createReusedRuleSourcesPort({
      location: {
        installRoot: "/repo/tools/hone",
        installForm: "package",
        locate: () => ({
          outcome: "ok",
          value: "/repo/node_modules/@typescript-eslint/eslint-plugin/dist/index.js",
        }),
      },
      modules: { eslintRules: vi.fn<ReusedRuleModules["eslintRules"]>(), typescriptEslintPlugin },
    });

    const peers = await port.readPeers({ sources: ["typescript-eslint"] });

    expect({ peers, imported: typescriptEslintPlugin.mock.calls }).toEqual({
      peers: { outcome: "ok", value: null },
      imported: [],
    });
  });
});

describe("createDeferredReusedRuleSourcesPort", () => {
  it("reads through the port its peers make once they load", async () => {
    const locate = vi.fn<PackageLocationPort["locate"]>().mockThrow({
      code: "ERR_MODULE_NOT_FOUND",
      message: "Cannot find package '@typescript-eslint/eslint-plugin' imported from /repo/x.ts",
    });
    const port = createDeferredReusedRuleSourcesPort({
      peers: Promise.resolve({
        outcome: "ok",
        value: {
          location: { installRoot: "/repo/tools/hone", installForm: "package", locate },
          modules: {
            eslintRules: vi.fn<ReusedRuleModules["eslintRules"]>(),
            typescriptEslintPlugin: vi.fn<ReusedRuleModules["typescriptEslintPlugin"]>(),
          },
        },
      }),
    });

    const peers = await port.readPeers({ sources: ["typescript-eslint"] });

    expect(peers).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "toolchain-unavailable",
          peers: [
            {
              packageName: "@typescript-eslint/eslint-plugin",
              peer: "optional",
              supported: "^8.58.0",
              found: { state: "not-installed" },
            },
          ],
        },
      ],
    });
  });

  it("gives the peers' load failure from both reads when they cannot load", async () => {
    const unresolved: Result<never, RunnerFailures> = {
      outcome: "failed",
      error: [
        {
          kind: "tool-failed",
          detail: { kind: "unconverted", text: "Hone could not resolve its install root" },
        },
      ],
    };
    const port = createDeferredReusedRuleSourcesPort({ peers: Promise.resolve(unresolved) });

    const peers = await port.readPeers({ sources: ["typescript-eslint"] });
    const read = await port.read({ sources: ["typescript-eslint"] });

    expect({ peers, read }).toEqual({ peers: unresolved, read: unresolved });
  });
});
