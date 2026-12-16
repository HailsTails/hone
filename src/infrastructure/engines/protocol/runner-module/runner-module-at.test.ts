import { assert, describe, expect, it, vi } from "vitest";

import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import type { PackageLocationPort } from "../../../node/modules/package-location-port.ts";
import { createPathPort } from "../../../node/path-port.ts";
import type { TypescriptVersionModule } from "../toolchain/typescript-peer-requirement.ts";
import { createRunnerModuleAt } from "./runner-module-at.ts";

describe("createRunnerModuleAt", () => {
  it("finds ESLint, its parser and a supported typescript under the install root, then loads the ESLint runner from its place there", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const load = vi
      .fn<ModuleLoaderPort["load"]>()
      .mockResolvedValue({ outcome: "ok", value: { namedChecksRunner: "the runner" } });
    const locate = vi
      .fn<PackageLocationPort["locate"]>()
      .mockReturnValue({ outcome: "ok", value: "/repo/node_modules/package/index.js" });
    const typescript = vi
      .fn<() => Promise<TypescriptVersionModule>>()
      .mockResolvedValue({ default: { version: "6.0.3" } });
    const packageLocation = vi
      .fn<Parameters<typeof createRunnerModuleAt>[0]["packageLocation"]>()
      .mockReturnValue({ installRoot: "/install", installForm: "package", locate });
    const runnerModuleAt = createRunnerModuleAt({ packageLocation, typescript });

    const loaded = await runnerModuleAt({
      installRoot: installRoot.value,
      moduleExtension: ".js",
      modules: { load },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      mechanism: "eslint",
    });

    expect({
      loaded,
      loads: load.mock.calls,
      packages: packageLocation.mock.calls,
      located: locate.mock.calls,
    }).toEqual({
      loaded: { outcome: "ok", value: { namedChecksRunner: "the runner" } },
      loads: [[{ path: "/install/src/infrastructure/engines/eslint/runner/runner.js" }]],
      packages: [[{ installRoot: "/install", installForm: "package" }]],
      located: [
        [{ packageName: "eslint" }],
        [{ packageName: "@typescript-eslint/parser" }],
        [{ packageName: "typescript" }],
      ],
    });
  });

  it("names eslint as not installed, with its supported range, and never loads the ESLint runner that imports it, leaving out an installed TypeScript ESLint plugin", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const load = vi.fn<ModuleLoaderPort["load"]>();
    const locate = vi
      .fn<PackageLocationPort["locate"]>()
      .mockThrowOnce({
        code: "ERR_MODULE_NOT_FOUND",
        message: "Cannot find package 'eslint' imported from /install/x.js",
      })
      .mockReturnValue({ outcome: "ok", value: "/repo/node_modules/package/index.js" });
    const typescript = vi
      .fn<() => Promise<TypescriptVersionModule>>()
      .mockResolvedValue({ default: { version: "6.0.3" } });
    const runnerModuleAt = createRunnerModuleAt({
      packageLocation: (options) => ({ ...options, locate }),
      typescript,
    });

    const loaded = await runnerModuleAt({
      installRoot: installRoot.value,
      moduleExtension: ".js",
      modules: { load },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      mechanism: "eslint",
    });

    expect({ loaded, loads: load.mock.calls }).toEqual({
      loaded: {
        outcome: "failed",
        error: {
          kind: "toolchain-unavailable",
          peers: [
            {
              packageName: "eslint",
              peer: "optional",
              supported: "^9.39.5 || ^10.15.0",
              found: "not installed",
            },
          ],
        },
      },
      loads: [],
    });
  });

  it("names every ESLint peer that is not installed, the TypeScript ESLint plugin with them, and never loads the ESLint runner", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const load = vi.fn<ModuleLoaderPort["load"]>();
    const locate = vi
      .fn<PackageLocationPort["locate"]>()
      .mockThrowOnce({
        code: "ERR_MODULE_NOT_FOUND",
        message: "Cannot find package 'eslint' imported from /install/x.js",
      })
      .mockThrowOnce({
        code: "ERR_MODULE_NOT_FOUND",
        message: "Cannot find package '@typescript-eslint/parser' imported from /install/x.js",
      })
      .mockReturnValueOnce({ outcome: "ok", value: "/repo/node_modules/typescript/index.js" })
      .mockThrowOnce({
        code: "ERR_MODULE_NOT_FOUND",
        message:
          "Cannot find package '@typescript-eslint/eslint-plugin' imported from /install/x.js",
      });
    const typescript = vi
      .fn<() => Promise<TypescriptVersionModule>>()
      .mockResolvedValue({ default: { version: "6.0.3" } });
    const runnerModuleAt = createRunnerModuleAt({
      packageLocation: (options) => ({ ...options, locate }),
      typescript,
    });

    const loaded = await runnerModuleAt({
      installRoot: installRoot.value,
      moduleExtension: ".js",
      modules: { load },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      mechanism: "eslint",
    });

    expect({ loaded, loads: load.mock.calls }).toEqual({
      loaded: {
        outcome: "failed",
        error: {
          kind: "toolchain-unavailable",
          peers: [
            {
              packageName: "eslint",
              peer: "optional",
              supported: "^9.39.5 || ^10.15.0",
              found: "not installed",
            },
            {
              packageName: "@typescript-eslint/parser",
              peer: "optional",
              supported: "^8.58.0",
              found: "not installed",
            },
            {
              packageName: "@typescript-eslint/eslint-plugin",
              peer: "optional",
              supported: "^8.58.0",
              found: "not installed",
            },
          ],
        },
      },
      loads: [],
    });
  });

  it("names a TypeScript 7 root, whose parser fails as it loads, and never loads the ESLint runner that imports the parser", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const load = vi.fn<ModuleLoaderPort["load"]>();
    const locate = vi
      .fn<PackageLocationPort["locate"]>()
      .mockReturnValue({ outcome: "ok", value: "/repo/node_modules/package/index.js" });
    const typescript = vi
      .fn<() => Promise<TypescriptVersionModule>>()
      .mockResolvedValue({ default: { version: "7.0.2" } });
    const runnerModuleAt = createRunnerModuleAt({
      packageLocation: (options) => ({ ...options, locate }),
      typescript,
    });

    const loaded = await runnerModuleAt({
      installRoot: installRoot.value,
      moduleExtension: ".js",
      modules: { load },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      mechanism: "eslint",
    });

    expect({ loaded, loads: load.mock.calls }).toEqual({
      loaded: {
        outcome: "failed",
        error: {
          kind: "toolchain-unavailable",
          peers: [
            {
              packageName: "typescript",
              peer: "required",
              supported: ">=4.8.4 <7.0.0",
              found: "7.0.2",
            },
          ],
        },
      },
      loads: [],
    });
  });

  it("looks for no package and reads no typescript before loading the walker's runner, which imports none statically", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const load = vi
      .fn<ModuleLoaderPort["load"]>()
      .mockResolvedValue({ outcome: "ok", value: { namedChecksRunner: "the runner" } });
    const locate = vi.fn<PackageLocationPort["locate"]>();
    const typescript = vi.fn<() => Promise<TypescriptVersionModule>>();
    const runnerModuleAt = createRunnerModuleAt({
      packageLocation: (options) => ({ ...options, locate }),
      typescript,
    });

    const loaded = await runnerModuleAt({
      installRoot: installRoot.value,
      moduleExtension: ".js",
      modules: { load },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      mechanism: "walker",
    });

    expect({ loaded, located: locate.mock.calls, read: typescript.mock.calls }).toEqual({
      loaded: { outcome: "ok", value: { namedChecksRunner: "the runner" } },
      located: [],
      read: [],
    });
  });
  it("looks for no package and reads no typescript before loading Oxlint's runner, which imports none statically", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const load = vi
      .fn<ModuleLoaderPort["load"]>()
      .mockResolvedValue({ outcome: "ok", value: { namedChecksRunner: "the runner" } });
    const locate = vi.fn<PackageLocationPort["locate"]>();
    const typescript = vi.fn<() => Promise<TypescriptVersionModule>>();
    const runnerModuleAt = createRunnerModuleAt({
      packageLocation: (options) => ({ ...options, locate }),
      typescript,
    });

    const loaded = await runnerModuleAt({
      installRoot: installRoot.value,
      moduleExtension: ".js",
      modules: { load },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      mechanism: "oxlint",
    });

    expect({ loaded, located: locate.mock.calls, read: typescript.mock.calls }).toEqual({
      loaded: { outcome: "ok", value: { namedChecksRunner: "the runner" } },
      located: [],
      read: [],
    });
  });
});
