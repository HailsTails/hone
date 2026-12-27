import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { createDefaultFileTextPort } from "../../../../node/file-system/file-text-port.ts";
import { createDefaultModuleLoaderPort } from "../../../../node/modules/module-loader-port.ts";
import { createDefaultPathPort, createPathPort } from "../../../../node/path-port.ts";
import type { PieceRule } from "../pieces/reused-rule-port.ts";
import type { ReusedRuleSourcesPort } from "../pieces/reused-rule-sources-port.ts";
import {
  loadEslintBoundary,
  loadInstalledEslintBoundary,
} from "../toolchain/eslint-boundary-load.ts";
import type { PluginCheck } from "./check-rule-id.ts";
import { createPluginAt, createPluginWith } from "./plugin-build.ts";

const SKIPPED_TESTS_CHECK: PluginCheck = {
  name: "skipped-tests",
  symptom: {
    name: "test-switched-off",
    title: "Test switched off",
    ruleSet: "hone",
  },
  engines: [{ name: "eslint" }],
};

const UNREADABLE_FILE_TEXT: FileTextPort = {
  read: (request) => ({
    outcome: "failed",
    error: { kind: "unreadable", path: request.path, detail: "ENOENT" },
  }),
  exists: () => "absent",
  write: (request) => ({
    outcome: "failed",
    error: { kind: "unwritable", path: request.path, detail: "EROFS" },
  }),
};

const UNLOADABLE_MODULES: ModuleLoaderPort = {
  load: async (request) => ({
    outcome: "failed",
    error: { kind: "module-unloadable", path: request.path, detail: "ENOENT" },
  }),
};

describe("createPluginAt", () => {
  it("fails as ESLint's runner failing, naming the check, when no piece of the install holds its rule", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");

    const built = await createPluginAt({
      checks: [SKIPPED_TESTS_CHECK],
      installRoot: installRoot.value,
      fileText: UNREADABLE_FILE_TEXT,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      modules: UNLOADABLE_MODULES,
    });

    expect(built).toEqual({
      outcome: "failed",
      error: {
        kind: "engine-failed",
        engine: "eslint",
        failures: [
          {
            kind: "tool-failed",
            detail: {
              kind: "check-rule-missing",
              ruleId: "hone/test-switched-off#skipped-tests",
            },
          },
        ],
      },
    });
  });

  it("builds a plugin holding the installed toolchain's rule for a piece that reuses it", async () => {
    const installRoot = absolutePathSchema.parse(`${import.meta.dirname}/../../../../../..`);

    const built = await createPluginAt({
      checks: [
        {
          name: "non-null-assertions",
          symptom: { name: "claimed-type", title: "Claimed type", ruleSet: "hone" },
          engines: [{ name: "eslint" }],
        },
      ],
      installRoot,
      fileText: createDefaultFileTextPort({}),
      path: createDefaultPathPort({}),
      modules: createDefaultModuleLoaderPort({}),
    });

    expect(built).toEqual({
      outcome: "ok",
      value: {
        meta: { name: "@hailstails/hone/eslint-plugin", version: "0.0.0-local" },
        editions: {},
        rules: {
          "claimed-type#non-null-assertions": {
            meta: expect.anything(),
            create: expect.any(Function),
          },
        },
      },
    });
  });

  it("holds a rule only for the check that runs on ESLint, not for a walker or Oxlint check", async () => {
    const installRoot = absolutePathSchema.parse(`${import.meta.dirname}/../../../../../..`);

    const built = await createPluginAt({
      checks: [
        {
          name: "non-null-assertions",
          symptom: { name: "claimed-type", title: "Claimed type", ruleSet: "hone" },
          engines: [{ name: "eslint" }],
        },
        {
          name: "test-body",
          symptom: { name: "branch-in-a-test", title: "Branch in a test", ruleSet: "hone" },
          engines: [{ name: "walker" }],
        },
        {
          name: "focused-tests",
          symptom: { name: "test-switched-off", title: "Test switched off", ruleSet: "hone" },
          engines: [{ name: "oxlint" }],
        },
      ],
      installRoot,
      fileText: createDefaultFileTextPort({}),
      path: createDefaultPathPort({}),
      modules: createDefaultModuleLoaderPort({}),
    });

    expect(built).toEqual({
      outcome: "ok",
      value: {
        meta: { name: "@hailstails/hone/eslint-plugin", version: "0.0.0-local" },
        editions: {},
        rules: {
          "claimed-type#non-null-assertions": {
            meta: expect.anything(),
            create: expect.any(Function),
          },
        },
      },
    });
  });
});

describe("createPluginWith", () => {
  it("reads every reused source and builds the reusing check's rule from it", async () => {
    const installRoot = absolutePathSchema.parse(`${import.meta.dirname}/../../../../../..`);
    const reused: PieceRule = {
      meta: { type: "suggestion", schema: false, docs: { description: "reused" } },
      create: () => ({}),
    };
    const read = vi.fn<ReusedRuleSourcesPort["read"]>().mockResolvedValue({
      outcome: "ok",
      value: { read: () => ({ outcome: "ok", value: reused }) },
    });

    const built = await createPluginWith({
      checks: [
        {
          name: "explicit-any",
          symptom: { name: "untyped-value", title: "Untyped value", ruleSet: "hone" },
          engines: [{ name: "eslint" }],
        },
      ],
      installRoot,
      fileText: createDefaultFileTextPort({}),
      path: createDefaultPathPort({}),
      modules: createDefaultModuleLoaderPort({}),
      loadBoundary: loadInstalledEslintBoundary,
      reusedRuleSources: {
        readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
        read,
      },
    });

    expect({ built, asked: read.mock.calls }).toEqual({
      built: {
        outcome: "ok",
        value: {
          meta: { name: "@hailstails/hone/eslint-plugin", version: "0.0.0-local" },
          editions: {},
          rules: {
            "untyped-value#explicit-any": {
              meta: { type: "suggestion", schema: false, docs: { description: "reused" } },
              create: expect.any(Function),
            },
          },
        },
      },
      asked: [[{ sources: ["eslint", "typescript-eslint", "typescript-eslint-extended"] }]],
    });
  });

  it("reads only ESLint's core rules, and still builds every rule, when the typescript-eslint plugin is not installed", async () => {
    const installRoot = absolutePathSchema.parse(`${import.meta.dirname}/../../../../../..`);
    const reused: PieceRule = {
      meta: { type: "suggestion", schema: false, docs: { description: "reused" } },
      create: () => ({}),
    };
    const read = vi
      .fn<ReusedRuleSourcesPort["read"]>()
      .mockResolvedValueOnce({
        outcome: "failed",
        error: [
          {
            kind: "toolchain-unavailable",
            peers: [
              {
                packageName: "@typescript-eslint/eslint-plugin",
                peer: "optional",
                supported: "^8.73.0",
                found: { state: "not-installed" },
              },
            ],
          },
        ],
      })
      .mockResolvedValueOnce({
        outcome: "ok",
        value: { read: () => ({ outcome: "ok", value: reused }) },
      });

    const built = await createPluginWith({
      checks: [
        {
          name: "explicit-any",
          symptom: { name: "untyped-value", title: "Untyped value", ruleSet: "hone" },
          engines: [{ name: "eslint" }],
        },
      ],
      installRoot,
      fileText: createDefaultFileTextPort({}),
      path: createDefaultPathPort({}),
      modules: createDefaultModuleLoaderPort({}),
      loadBoundary: loadInstalledEslintBoundary,
      reusedRuleSources: { readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(), read },
    });

    expect({ built, asked: read.mock.calls }).toEqual({
      built: {
        outcome: "ok",
        value: {
          meta: { name: "@hailstails/hone/eslint-plugin", version: "0.0.0-local" },
          editions: {},
          rules: {
            "untyped-value#explicit-any": {
              meta: { type: "suggestion", schema: false, docs: { description: "reused" } },
              create: expect.any(Function),
            },
          },
        },
      },
      asked: [
        [{ sources: ["eslint", "typescript-eslint", "typescript-eslint-extended"] }],
        [{ sources: ["eslint"] }],
      ],
    });
  });

  it("does not fall back to ESLint's core rules when the missing typescript-eslint plugin comes with another failure", async () => {
    const installRoot = absolutePathSchema.parse(`${import.meta.dirname}/../../../../../..`);
    const read = vi.fn<ReusedRuleSourcesPort["read"]>().mockResolvedValue({
      outcome: "failed",
      error: [
        {
          kind: "toolchain-unavailable",
          peers: [
            {
              packageName: "@typescript-eslint/eslint-plugin",
              peer: "optional",
              supported: "^8.73.0",
              found: { state: "not-installed" },
            },
          ],
        },
        {
          kind: "tool-failed",
          detail: { kind: "unconverted", text: "ESLint's core rules could not be read" },
        },
      ],
    });

    const built = await createPluginWith({
      checks: [],
      installRoot,
      fileText: createDefaultFileTextPort({}),
      path: createDefaultPathPort({}),
      modules: createDefaultModuleLoaderPort({}),
      loadBoundary: loadInstalledEslintBoundary,
      reusedRuleSources: { readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(), read },
    });

    expect({ built, asked: read.mock.calls }).toEqual({
      built: {
        outcome: "failed",
        error: {
          kind: "engine-failed",
          engine: "eslint",
          failures: [
            {
              kind: "toolchain-unavailable",
              peers: [
                {
                  packageName: "@typescript-eslint/eslint-plugin",
                  peer: "optional",
                  supported: "^8.73.0",
                  found: { state: "not-installed" },
                },
              ],
            },
            {
              kind: "tool-failed",
              detail: { kind: "unconverted", text: "ESLint's core rules could not be read" },
            },
          ],
        },
      },
      asked: [[{ sources: ["eslint", "typescript-eslint", "typescript-eslint-extended"] }]],
    });
  });

  it("builds a rule that reports nothing for a check reusing typescript-eslint when that plugin is not installed", async () => {
    const installRoot = absolutePathSchema.parse(`${import.meta.dirname}/../../../../../..`);
    const read = vi
      .fn<ReusedRuleSourcesPort["read"]>()
      .mockResolvedValueOnce({
        outcome: "failed",
        error: [
          {
            kind: "toolchain-unavailable",
            peers: [
              {
                packageName: "@typescript-eslint/eslint-plugin",
                peer: "optional",
                supported: "^8.73.0",
                found: { state: "not-installed" },
              },
            ],
          },
        ],
      })
      .mockResolvedValueOnce({
        outcome: "ok",
        value: {
          read: (request) => ({ outcome: "failed", error: { kind: "source-unread", ...request } }),
        },
      });

    const built = await createPluginWith({
      checks: [
        {
          name: "explicit-any",
          symptom: { name: "untyped-value", title: "Untyped value", ruleSet: "hone" },
          engines: [{ name: "eslint" }],
        },
      ],
      installRoot,
      fileText: createDefaultFileTextPort({}),
      path: createDefaultPathPort({}),
      modules: createDefaultModuleLoaderPort({}),
      loadBoundary: loadInstalledEslintBoundary,
      reusedRuleSources: { readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(), read },
    });

    expect(built).toEqual({
      outcome: "ok",
      value: {
        meta: { name: "@hailstails/hone/eslint-plugin", version: "0.0.0-local" },
        editions: {},
        rules: {
          "untyped-value#explicit-any": {
            meta: { type: "problem", schema: false, messages: undefined },
            create: expect.any(Function),
          },
        },
      },
    });
  });

  it("fails as ESLint's runner failing with the unsupported typescript-eslint plugin's version", async () => {
    const installRoot = absolutePathSchema.parse(`${import.meta.dirname}/../../../../../..`);
    const read = vi.fn<ReusedRuleSourcesPort["read"]>().mockResolvedValue({
      outcome: "failed",
      error: [
        {
          kind: "toolchain-unavailable",
          peers: [
            {
              packageName: "@typescript-eslint/eslint-plugin",
              peer: "optional",
              supported: "^8.73.0",
              found: { state: "installed", version: "7.18.0" },
            },
          ],
        },
      ],
    });

    const built = await createPluginWith({
      checks: [SKIPPED_TESTS_CHECK],
      installRoot,
      fileText: createDefaultFileTextPort({}),
      path: createDefaultPathPort({}),
      modules: createDefaultModuleLoaderPort({}),
      loadBoundary: loadInstalledEslintBoundary,
      reusedRuleSources: { readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(), read },
    });

    expect({ built, asked: read.mock.calls }).toEqual({
      built: {
        outcome: "failed",
        error: {
          kind: "engine-failed",
          engine: "eslint",
          failures: [
            {
              kind: "toolchain-unavailable",
              peers: [
                {
                  packageName: "@typescript-eslint/eslint-plugin",
                  peer: "optional",
                  supported: "^8.73.0",
                  found: { state: "installed", version: "7.18.0" },
                },
              ],
            },
          ],
        },
      },
      asked: [[{ sources: ["eslint", "typescript-eslint", "typescript-eslint-extended"] }]],
    });
  });

  it("fails as ESLint's runner failing with why the installed typescript-eslint plugin won't load", async () => {
    const installRoot = absolutePathSchema.parse(`${import.meta.dirname}/../../../../../..`);
    const read = vi.fn<ReusedRuleSourcesPort["read"]>().mockResolvedValue({
      outcome: "failed",
      error: [
        {
          kind: "toolchain-unavailable",
          peers: [
            {
              packageName: "@typescript-eslint/eslint-plugin",
              peer: "optional",
              supported: "^8.73.0",
              found: { state: "unloadable", detail: "Unexpected end of JSON input" },
            },
          ],
        },
      ],
    });

    const built = await createPluginWith({
      checks: [SKIPPED_TESTS_CHECK],
      installRoot,
      fileText: createDefaultFileTextPort({}),
      path: createDefaultPathPort({}),
      modules: createDefaultModuleLoaderPort({}),
      loadBoundary: loadInstalledEslintBoundary,
      reusedRuleSources: { readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(), read },
    });

    expect({ built, asked: read.mock.calls }).toEqual({
      built: {
        outcome: "failed",
        error: {
          kind: "engine-failed",
          engine: "eslint",
          failures: [
            {
              kind: "toolchain-unavailable",
              peers: [
                {
                  packageName: "@typescript-eslint/eslint-plugin",
                  peer: "optional",
                  supported: "^8.73.0",
                  found: { state: "unloadable", detail: "Unexpected end of JSON input" },
                },
              ],
            },
          ],
        },
      },
      asked: [[{ sources: ["eslint", "typescript-eslint", "typescript-eslint-extended"] }]],
    });
  });

  it("fails as ESLint's runner failing with where the shadowed typescript-eslint plugin resolves from", async () => {
    const installRoot = absolutePathSchema.parse(`${import.meta.dirname}/../../../../../..`);
    const read = vi.fn<ReusedRuleSourcesPort["read"]>().mockResolvedValue({
      outcome: "failed",
      error: [
        {
          kind: "toolchain-shadowed",
          packageName: "@typescript-eslint/eslint-plugin",
          location: "/repo/tools/hone/node_modules/@typescript-eslint/eslint-plugin/dist/index.js",
          installRoot: "/repo/tools/hone",
        },
      ],
    });

    const built = await createPluginWith({
      checks: [SKIPPED_TESTS_CHECK],
      installRoot,
      fileText: createDefaultFileTextPort({}),
      path: createDefaultPathPort({}),
      modules: createDefaultModuleLoaderPort({}),
      loadBoundary: loadInstalledEslintBoundary,
      reusedRuleSources: { readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(), read },
    });

    expect({ built, asked: read.mock.calls }).toEqual({
      built: {
        outcome: "failed",
        error: {
          kind: "engine-failed",
          engine: "eslint",
          failures: [
            {
              kind: "toolchain-shadowed",
              packageName: "@typescript-eslint/eslint-plugin",
              location:
                "/repo/tools/hone/node_modules/@typescript-eslint/eslint-plugin/dist/index.js",
              installRoot: "/repo/tools/hone",
            },
          ],
        },
      },
      asked: [[{ sources: ["eslint", "typescript-eslint", "typescript-eslint-extended"] }]],
    });
  });

  it("fails as ESLint's runner failing when even ESLint's core rules cannot be read", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const read = vi.fn<ReusedRuleSourcesPort["read"]>().mockResolvedValue({
      outcome: "failed",
      error: [
        {
          kind: "tool-failed",
          detail: { kind: "unconverted", text: "the core rules module is malformed" },
        },
      ],
    });

    const built = await createPluginWith({
      checks: [SKIPPED_TESTS_CHECK],
      installRoot: installRoot.value,
      fileText: UNREADABLE_FILE_TEXT,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      modules: UNLOADABLE_MODULES,
      loadBoundary: loadInstalledEslintBoundary,
      reusedRuleSources: {
        readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
        read,
      },
    });

    expect(built).toEqual({
      outcome: "failed",
      error: {
        kind: "engine-failed",
        engine: "eslint",
        failures: [
          {
            kind: "tool-failed",
            detail: { kind: "unconverted", text: "the core rules module is malformed" },
          },
        ],
      },
    });
  });

  it("fails as ESLint's runner failing with each piece the reused rules report on old walker contract names", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const read = vi.fn<ReusedRuleSourcesPort["read"]>().mockResolvedValue({
      outcome: "failed",
      error: [
        {
          kind: "pieces-on-old-names",
          pieces: [
            {
              pieceRoot: "/repo/rules/cast",
              renamed: [{ old: "prepare", current: "createPreparedCheck" }],
            },
          ],
        },
      ],
    });

    const built = await createPluginWith({
      checks: [SKIPPED_TESTS_CHECK],
      installRoot: installRoot.value,
      fileText: UNREADABLE_FILE_TEXT,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      modules: UNLOADABLE_MODULES,
      loadBoundary: loadInstalledEslintBoundary,
      reusedRuleSources: {
        readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
        read,
      },
    });

    expect(built).toEqual({
      outcome: "failed",
      error: {
        kind: "engine-failed",
        engine: "eslint",
        failures: [
          {
            kind: "pieces-on-old-names",
            pieces: [
              {
                pieceRoot: "/repo/rules/cast",
                renamed: [{ old: "prepare", current: "createPreparedCheck" }],
              },
            ],
          },
        ],
      },
    });
  });

  it("fails as ESLint's runner failing with the version of an ESLint it doesn't support", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");

    const built = await createPluginWith({
      checks: [],
      installRoot: installRoot.value,
      fileText: UNREADABLE_FILE_TEXT,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      modules: UNLOADABLE_MODULES,
      loadBoundary: () => loadEslintBoundary({ version: "8.57.1" }),
      reusedRuleSources: {
        readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
        read: vi.fn<ReusedRuleSourcesPort["read"]>().mockResolvedValue({
          outcome: "ok",
          value: {
            read: (request) => ({
              outcome: "failed",
              error: { kind: "source-unread", ...request },
            }),
          },
        }),
      },
    });

    expect(built).toEqual({
      outcome: "failed",
      error: {
        kind: "engine-failed",
        engine: "eslint",
        failures: [
          {
            kind: "tool-failed",
            detail: { kind: "eslint-major-unsupported", version: "8.57.1" },
          },
        ],
      },
    });
  });
});
