import { afterEach, assert, describe, expect, it, vi } from "vitest";

import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import type { PackageLocationPort } from "../../../../node/modules/package-location-port.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import { eslint9ToolchainModules } from "./eslint-9/eslint-9-engine.ts";
import { loadEslintBoundary } from "./eslint-boundary-load.ts";
import {
  defaultEslintToolchainModules,
  defaultEslintToolchainPeers,
  type EslintToolchainModules,
  type EslintToolchainPeers,
  loadEslintToolchain,
} from "./eslint-toolchain.ts";
import { createInstalledReusedRulePeers } from "./installed-reused-rules.ts";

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
  found: { state: "not-installed" },
};

const PARSER_NOT_INSTALLED = {
  packageName: "@typescript-eslint/parser",
  peer: "optional",
  supported: "^8.58.0",
  found: { state: "not-installed" },
};

const locatedBy = (locate: PackageLocationPort["locate"]): EslintToolchainPeers => ({
  ...DEVELOPMENT_PEERS,
  location: { installRoot: INSTALL_ROOT, installForm: "package", locate },
});

describe("defaultEslintToolchainPeers", () => {
  it("locates its peers where Hone's ESLint plugin entry locates the reused rules' peers", () => {
    const options: Parameters<typeof defaultEslintToolchainPeers>[0] = {
      installRoot: "/repo/tools/hone",
      installForm: "package",
    };
    const reusedRulePeers = createInstalledReusedRulePeers(options);

    const peers = defaultEslintToolchainPeers(options);

    expect(peers.location).toEqual(reusedRulePeers.location);
  });
});

describe("loadEslintToolchain over the development install", () => {
  it.each([
    { line: "eslint-10", modules: DEVELOPMENT_PEERS.modules },
    { line: "eslint-9", modules: eslint9ToolchainModules },
  ])("loads the $line toolchain and names the ESLint version it loaded", async ({ modules }) => {
    const { ESLint } = await modules.eslint();
    const boundary = await loadEslintBoundary({ version: ESLint.version });
    assert(boundary.outcome === "ok");

    const eslintToolchain = await loadEslintToolchain({
      peers: { location: DEVELOPMENT_PEERS.location, modules },
    });

    expect(eslintToolchain).toEqual({
      outcome: "ok",
      value: {
        eslintVersion: ESLint.version,
        boundary: boundary.value,
        createEslint: expect.any(Function),
      },
    });
  });

  it.each([
    { line: "eslint-10", modules: DEVELOPMENT_PEERS.modules },
    { line: "eslint-9", modules: eslint9ToolchainModules },
  ])(
    "builds the $line surface so a block Hone writes reads TypeScript with the loaded parser",
    async ({ modules }) => {
      const toolchain = await loadEslintToolchain({
        peers: { location: DEVELOPMENT_PEERS.location, modules },
      });
      assert(toolchain.outcome === "ok");
      const cwd = absolutePathSchema.parse(import.meta.dirname);
      const filePath = absolutePathSchema.parse(
        createDefaultPathPort({}).join({ segments: [import.meta.dirname, "a.ts"] }),
      );

      const linted = await toolchain.value
        .createEslint({
          options: {
            cwd,
            overrideConfigFile: true,
            ignore: false,
            overrideConfig: { files: ["**/*.ts"], plugins: {}, rules: {} },
          },
        })
        .lintText({ code: "const a: number = 1;\ninterface B {}\n", filePath });

      expect(linted).toEqual([{ filePath, messages: [] }]);
    },
  );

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
      error: [{ kind: "toolchain-unavailable", peers: [ESLINT_NOT_INSTALLED] }],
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
        error: [
          {
            kind: "toolchain-unavailable",
            peers: [{ ...ESLINT_NOT_INSTALLED, found: { state: "installed", version } }],
          },
        ],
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
      error: [{ kind: "toolchain-unavailable", peers: [PARSER_NOT_INSTALLED] }],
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
      error: [
        {
          kind: "toolchain-shadowed",
          packageName: "eslint",
          location: "/repo/tools/hone/node_modules/eslint/lib/api.js",
          installRoot: INSTALL_ROOT,
        },
        {
          kind: "toolchain-shadowed",
          packageName: "@typescript-eslint/parser",
          location: "/repo/tools/hone/node_modules/eslint/lib/api.js",
          installRoot: INSTALL_ROOT,
        },
      ],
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
      error: [
        { kind: "toolchain-unavailable", peers: [ESLINT_NOT_INSTALLED, PARSER_NOT_INSTALLED] },
      ],
    });
  });

  it("names the missing peers ahead of the shadowed one when one resolves from inside the core install", async () => {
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
      error: [
        { kind: "toolchain-unavailable", peers: [ESLINT_NOT_INSTALLED] },
        {
          kind: "toolchain-shadowed",
          packageName: "@typescript-eslint/parser",
          location: "/repo/tools/hone/node_modules/@typescript-eslint/parser/dist/index.js",
          installRoot: INSTALL_ROOT,
        },
      ],
    });
  });
});

describe("defaultEslintToolchainModules", () => {
  it("gives the installed TypeScript ESLint parser with its version", async () => {
    const loading = defaultEslintToolchainModules.typescriptParser;

    const parser = await loading();

    expect(parser.version).toMatch(/^8\./);
  });
});
