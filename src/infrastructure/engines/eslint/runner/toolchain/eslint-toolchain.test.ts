import { afterEach, describe, expect, it, vi } from "vitest";

import type { PackageLocationPort } from "../../../../node/modules/package-location-port.ts";
import { loadInstalledTypescript } from "../../../protocol/toolchain/typescript-peer-requirement.ts";
import { eslint9ToolchainModules } from "./eslint-9/eslint-9-engine.ts";
import {
  defaultEslintToolchainModules,
  defaultEslintToolchainPeers,
  type EslintToolchainModules,
  type EslintToolchainPeers,
  eslintBoundaryFor,
  loadEslintToolchain,
  readInstalledReusedRules,
} from "./eslint-toolchain.ts";
import { reusedEslintRules } from "./reused-eslint-rules.ts";
import type { ReusedRuleModules } from "./reused-rule-sources.ts";

const DEVELOPMENT_PEERS: EslintToolchainPeers = defaultEslintToolchainPeers({
  installRoot: `${import.meta.dirname}/../../../../../..`,
  installForm: "source",
});

const INSTALL_ROOT = "/repo/tools/hone";

const REPOSITORY_LOCATION: ReturnType<PackageLocationPort["locate"]> = {
  outcome: "ok",
  value: "/repo/node_modules/package/index.js",
};

const ESLINT_UNRESOLVED: Error & { code?: string } = new Error(
  `Cannot find package 'eslint' imported from ${INSTALL_ROOT}/x.ts`,
);
ESLINT_UNRESOLVED.code = "ERR_MODULE_NOT_FOUND";

const PARSER_UNRESOLVED: Error & { code?: string } = new Error(
  `Cannot find package '@typescript-eslint/parser' imported from ${INSTALL_ROOT}/x.ts`,
);
PARSER_UNRESOLVED.code = "ERR_MODULE_NOT_FOUND";

const ESLINT_NOT_INSTALLED = {
  packageName: "eslint",
  peer: "optional",
  supported: "^9.39.5 || ^10.15.0",
  found: "not installed",
};

const PARSER_NOT_INSTALLED = {
  packageName: "@typescript-eslint/parser",
  peer: "optional",
  supported: "^8.58.0",
  found: "not installed",
};

const locatedBy = (locate: PackageLocationPort["locate"]): EslintToolchainPeers => ({
  ...DEVELOPMENT_PEERS,
  location: { installRoot: INSTALL_ROOT, installForm: "package", locate },
});

describe("loadEslintToolchain over the development install", () => {
  it.each([
    { line: "eslint-10", modules: DEVELOPMENT_PEERS.modules },
    { line: "eslint-9", modules: eslint9ToolchainModules },
  ])("loads the $line toolchain and names the ESLint version it loaded", async ({ modules }) => {
    const eslintToolchain = loadEslintToolchain({
      peers: { location: DEVELOPMENT_PEERS.location, modules },
    });

    await expect(eslintToolchain).resolves.toMatchObject({
      outcome: "ok",
      value: {
        eslintVersion: expect.stringMatching(/^(9|10)\./),
        createEslint: expect.any(Function),
        typescriptParser: expect.objectContaining({ parseForESLint: expect.any(Function) }),
      },
    });
  });

  it("asks where eslint and the parser resolve, and never typescript, which the parser bounds, nor the plugin, which only reusing checks need", async () => {
    const locate = vi.fn<PackageLocationPort["locate"]>().mockReturnValue(REPOSITORY_LOCATION);

    await loadEslintToolchain({ peers: locatedBy(locate) });

    expect(locate.mock.calls).toEqual([
      [{ packageName: "eslint" }],
      [{ packageName: "@typescript-eslint/parser" }],
    ]);
  });

  it("loads the toolchain without importing typescript-eslint's plugin", async () => {
    const typescriptEslintPlugin = vi
      .fn<EslintToolchainModules["typescriptEslintPlugin"]>()
      .mockRejectedValue(new Error("Cannot find package '@typescript-eslint/eslint-plugin'"));

    const loaded = await loadEslintToolchain({
      peers: {
        ...DEVELOPMENT_PEERS,
        modules: { ...DEVELOPMENT_PEERS.modules, typescriptEslintPlugin },
      },
    });

    expect({ loaded: loaded.outcome, imported: typescriptEslintPlugin.mock.calls }).toEqual({
      loaded: "ok",
      imported: [],
    });
  });
});

describe("loadEslintToolchain when a peer is missing, unsupported or shadowed", () => {
  it("names eslint as not installed, with the supported range, when it alone does not resolve", async () => {
    const locate = vi
      .fn<PackageLocationPort["locate"]>()
      .mockThrowOnce(ESLINT_UNRESOLVED)
      .mockReturnValue(REPOSITORY_LOCATION);
    const eslintToolchain = loadEslintToolchain({ peers: locatedBy(locate) });

    await expect(eslintToolchain).resolves.toEqual({
      outcome: "failed",
      error: { kind: "toolchain-unavailable", peers: [ESLINT_NOT_INSTALLED] },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(["8.57.1", "9.11.1", "11.0.0"])(
    "names the installed eslint %s as outside the supported range",
    async (version) => {
      vi.spyOn((await DEVELOPMENT_PEERS.modules.eslint()).ESLint, "version", "get").mockReturnValue(
        version,
      );
      const eslintToolchain = loadEslintToolchain({ peers: DEVELOPMENT_PEERS });

      await expect(eslintToolchain).resolves.toEqual({
        outcome: "failed",
        error: {
          kind: "toolchain-unavailable",
          peers: [{ ...ESLINT_NOT_INSTALLED, found: version }],
        },
      });
    },
  );

  it("names @typescript-eslint/parser as not installed when it does not resolve", async () => {
    const locate = vi
      .fn<PackageLocationPort["locate"]>()
      .mockReturnValueOnce(REPOSITORY_LOCATION)
      .mockThrowOnce(PARSER_UNRESOLVED)
      .mockReturnValue(REPOSITORY_LOCATION);
    const eslintToolchain = loadEslintToolchain({ peers: locatedBy(locate) });

    await expect(eslintToolchain).resolves.toEqual({
      outcome: "failed",
      error: { kind: "toolchain-unavailable", peers: [PARSER_NOT_INSTALLED] },
    });
  });

  it("names the installed typescript beside a parser that cannot load, so a TypeScript 7 root is named", async () => {
    const typescriptParser = vi
      .fn<EslintToolchainModules["typescriptParser"]>()
      .mockRejectedValue(new Error("typescript-eslint does not support TS 7.0."));
    const typescript = vi
      .fn<EslintToolchainModules["typescript"]>()
      .mockResolvedValue({ default: { version: "7.0.2" } });
    const peers: EslintToolchainPeers = {
      ...DEVELOPMENT_PEERS,
      modules: { ...DEVELOPMENT_PEERS.modules, typescriptParser, typescript },
    };

    const eslintToolchain = await loadEslintToolchain({ peers });

    expect(eslintToolchain).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [
          {
            ...PARSER_NOT_INSTALLED,
            found: "unloadable: typescript-eslint does not support TS 7.0.",
          },
          {
            packageName: "typescript",
            peer: "required",
            supported: ">=4.8.4 <7.0.0",
            found: "7.0.2",
          },
        ],
      },
    });
  });

  it("names only the parser when it cannot load beside a supported typescript", async () => {
    const typescriptParser = vi
      .fn<EslintToolchainModules["typescriptParser"]>()
      .mockRejectedValue(new Error("parser broke"));
    const typescript = vi
      .fn<EslintToolchainModules["typescript"]>()
      .mockResolvedValue({ default: { version: "6.0.3" } });
    const peers: EslintToolchainPeers = {
      ...DEVELOPMENT_PEERS,
      modules: { ...DEVELOPMENT_PEERS.modules, typescriptParser, typescript },
    };

    const eslintToolchain = await loadEslintToolchain({ peers });

    expect(eslintToolchain).toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-unavailable",
        peers: [{ ...PARSER_NOT_INSTALLED, found: "unloadable: parser broke" }],
      },
    });
  });

  it("names eslint as shadowed when it resolves from inside the core install, and never loads it", async () => {
    const eslint = vi.fn<EslintToolchainModules["eslint"]>();

    const eslintToolchain = loadEslintToolchain({
      peers: {
        location: {
          installRoot: INSTALL_ROOT,
          installForm: "package",
          locate: () => ({
            outcome: "ok",
            value: "/repo/tools/hone/node_modules/eslint/lib/api.js",
          }),
        },
        modules: { ...DEVELOPMENT_PEERS.modules, eslint },
      },
    });

    await expect(eslintToolchain).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-shadowed",
        packageName: "eslint",
        location: "/repo/tools/hone/node_modules/eslint/lib/api.js",
        installRoot: INSTALL_ROOT,
      },
    });

    expect(eslint).not.toHaveBeenCalled();
  });
});

describe("loadEslintToolchain when more than one peer is unavailable", () => {
  it("names every ESLint peer that does not resolve in one failure, so one install fixes them all", async () => {
    const locate = vi
      .fn<PackageLocationPort["locate"]>()
      .mockThrowOnce(ESLINT_UNRESOLVED)
      .mockThrowOnce(PARSER_UNRESOLVED)
      .mockReturnValue(REPOSITORY_LOCATION);
    const eslintToolchain = loadEslintToolchain({ peers: locatedBy(locate) });

    await expect(eslintToolchain).resolves.toEqual({
      outcome: "failed",
      error: { kind: "toolchain-unavailable", peers: [ESLINT_NOT_INSTALLED, PARSER_NOT_INSTALLED] },
    });
  });

  it("names the shadowed peer rather than the missing ones when one resolves from inside the core install", async () => {
    const locate = vi
      .fn<PackageLocationPort["locate"]>()
      .mockThrowOnce(ESLINT_UNRESOLVED)
      .mockReturnValueOnce({
        outcome: "ok",
        value: "/repo/tools/hone/node_modules/@typescript-eslint/parser/dist/index.js",
      })
      .mockReturnValue(REPOSITORY_LOCATION);
    const eslintToolchain = loadEslintToolchain({ peers: locatedBy(locate) });

    await expect(eslintToolchain).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "toolchain-shadowed",
        packageName: "@typescript-eslint/parser",
        location: "/repo/tools/hone/node_modules/@typescript-eslint/parser/dist/index.js",
        installRoot: INSTALL_ROOT,
      },
    });
  });
});

describe("eslintBoundaryFor", () => {
  it("chooses the ESLint 9 boundary for an ESLint 9 release", async () => {
    const eslintBoundary = eslintBoundaryFor({ version: "9.39.5" });

    await expect(eslintBoundary).resolves.toMatchObject({
      outcome: "ok",
      value: { nearestLookup: { flags: ["v10_config_lookup_from_file"] } },
    });
  });

  it("chooses the ESLint 10 boundary for an ESLint 10 release", async () => {
    const eslintBoundary = eslintBoundaryFor({ version: "10.15.0" });

    await expect(eslintBoundary).resolves.toMatchObject({
      outcome: "ok",
      value: { nearestLookup: { flags: [] } },
    });
  });

  it("fails naming the release of an ESLint major that has no boundary", async () => {
    const eslintBoundary = eslintBoundaryFor({ version: "8.57.0" });

    await expect(eslintBoundary).resolves.toEqual({
      outcome: "failed",
      error: "no ESLint boundary exists for ESLint 8.57.0",
    });
  });
});

describe("defaultEslintToolchainModules", () => {
  it("reads ESLint's core rules from the module a projection imports them from", async () => {
    const rules = await defaultEslintToolchainModules.eslintRules();

    expect(rules).toBe(reusedEslintRules);
  });

  it("loads the installed typescript through the shared typescript loader", () => {
    const loader = defaultEslintToolchainModules.typescript;

    expect(loader).toBe(loadInstalledTypescript);
  });
});

describe("readInstalledReusedRules", () => {
  it("loads from each source only the rule that is read", async () => {
    const loadReassignment = vi
      .fn<() => unknown>()
      .mockReturnValue({ meta: { type: "suggestion" }, create: () => ({}) });
    const loadShadow = vi.fn<() => unknown>();
    const loadMaxParams = vi.fn<() => unknown>();
    const modules: ReusedRuleModules = {
      eslintRules: vi.fn<ReusedRuleModules["eslintRules"]>().mockResolvedValue({
        rules: Object.defineProperties(
          {},
          {
            "no-param-reassign": { enumerable: true, get: loadReassignment },
            "no-shadow": { enumerable: true, get: loadShadow },
          },
        ),
      }),
      typescriptEslintPlugin: vi
        .fn<ReusedRuleModules["typescriptEslintPlugin"]>()
        .mockResolvedValue({
          default: {
            meta: { version: "8.73.0" },
            rules: Object.defineProperties(
              {},
              { "max-params": { enumerable: true, get: loadMaxParams } },
            ),
          },
        }),
    };
    const port = await readInstalledReusedRules(modules);

    const rule = port.read({ reuses: "eslint", rule: "no-param-reassign" });

    expect({
      rule,
      reassignment: loadReassignment.mock.calls,
      shadow: loadShadow.mock.calls,
      maxParams: loadMaxParams.mock.calls,
    }).toEqual({
      rule: {
        outcome: "ok",
        value: { meta: { type: "suggestion" }, create: expect.any(Function) },
      },
      reassignment: [[]],
      shadow: [],
      maxParams: [],
    });
  });
});
