import { assert, describe, expect, it, vi } from "vitest";

import type { NamedEslintRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import type { FileRemovalPort } from "../../../../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
import { ruleSetNameOf } from "../../../../domain/rule-set/rule-set-name-of.ts";
import type { RunnerFailure, UnavailablePeer } from "../../../../domain/runner/runner-failure.ts";
import { everyOk } from "../../../../domain/settings/every-ok.ts";
import { createPathPort } from "../../../node/path-port.ts";
import { namedChecksRunnerModuleSchema } from "../../protocol/checks/checks-runner-module-schema.ts";
import { versionOneProjectionOver } from "./embedded-runner/create-eslint-runner.ts";
import { eslintRunnerModuleOver } from "./eslint-runner-module.ts";
import type { ReusedRuleSourcesPort } from "./pieces/reused-rule-sources-port.ts";

const INSTALL_ROOT = "/install";

const REPO_ROOT = "/repo";

const PLATFORM = {
  fileText: {
    read: vi.fn<FileTextPort["read"]>(),
    exists: vi.fn<FileTextPort["exists"]>(),
    write: vi.fn<FileTextPort["write"]>(),
  },
  fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
  modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
  moduleExtension: ".ts",
} as const;

const UNLOADED = {
  outcome: "failed",
  error: { kind: "runner-invalid-output", detail: "eslint could not be loaded" },
} as const;

const UNREAD_SOURCES: ReusedRuleSourcesPort = {
  readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
  read: vi.fn<ReusedRuleSourcesPort["read"]>(),
};

describe("eslintRunnerModuleOver", () => {
  it("makes a runner module core accepts, with the version 1 projection operations beside it", () => {
    const runnerModule = eslintRunnerModuleOver({
      toolchain: Promise.resolve(UNLOADED),
      reusedRuleSources: UNREAD_SOURCES,
      platform: PLATFORM,
    });

    const parsed = namedChecksRunnerModuleSchema.safeParse(runnerModule.namedChecksRunner);

    expect(parsed).toMatchObject({
      success: true,
      data: { fileScope: "typescript", projectedKinds: ["config-override", "inline-disable"] },
    });
    expect(runnerModule.versionOneProjectionOver).toBe(versionOneProjectionOver);
  });

  it("gives the toolchain's load failure from a run under named configuration files", async () => {
    const roots = everyOk({ entries: ["/repo", "/install"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const disciplinesEslint = createRepoPath("disciplines.eslint.mjs");
    assert(disciplinesEslint.outcome === "ok");
    const runnerModule = eslintRunnerModuleOver({
      toolchain: Promise.resolve(UNLOADED),
      reusedRuleSources: UNREAD_SOURCES,
      platform: PLATFORM,
    });

    const measured = await runnerModule.namedConfigurationRun({
      run: {
        repoRoot,
        installRoot,
        files: [],
        trackedPaths: [],
        uncheckedPaths: [],
        answered: [],
        declaredConfigRoots: [],
        declaredConfigLookup: undefined,
        testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
        layers: [],
        generated: [],
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        bindings: [],
      },
      names: {
        settingsFile: "disciplines.json",
        configuration: disciplinesEslint.value,
        ruleIds: new Map(),
        packageFiles: [],
      },
    });

    expect(measured).toStrictEqual(UNLOADED);
  });

  describe("when the ESLint toolchain fails with eslint and its parser unavailable", () => {
    const ESLINT_PEER: UnavailablePeer = {
      packageName: "eslint",
      peer: "optional",
      supported: "^9.39.5 || ^10.15.0",
      found: "not installed",
    };

    const PARSER_PEER: UnavailablePeer = {
      packageName: "@typescript-eslint/parser",
      peer: "optional",
      supported: "^8.58.0",
      found: "not installed",
    };

    const PLUGIN_PEER: UnavailablePeer = {
      packageName: "@typescript-eslint/eslint-plugin",
      peer: "optional",
      supported: "^8.58.0",
      found: "not installed",
    };

    const ESLINT_AND_PARSER_UNAVAILABLE: RunnerFailure = {
      kind: "toolchain-unavailable",
      peers: [ESLINT_PEER, PARSER_PEER],
    };

    const RUN = {
      answered: [],
      declaredConfigRoots: [],
      declaredConfigLookup: undefined,
      testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
      layers: [],
      generated: [],
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      uncheckedPaths: [],
      projectionKind: "mjs",
      bindings: [],
    } satisfies Omit<NamedEslintRunRequest, "files" | "trackedPaths" | "repoRoot" | "installRoot">;

    it("names the typescript-eslint plugin too when a selected check's piece reuses it", async () => {
      const roots = everyOk({
        entries: [REPO_ROOT, INSTALL_ROOT] as const,
        resolve: createAbsoluteRoot,
      });
      assert(roots.outcome === "ok");
      const [repoRoot, installRoot] = roots.value;
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const aFile = createRepoPath("src/a.ts");
      assert(aFile.outcome === "ok");
      const readPeers = vi.fn<ReusedRuleSourcesPort["readPeers"]>().mockResolvedValue({
        outcome: "failed",
        error: { kind: "toolchain-unavailable", peers: [PLUGIN_PEER] },
      });
      const runnerModule = eslintRunnerModuleOver({
        toolchain: Promise.resolve({ outcome: "failed", error: ESLINT_AND_PARSER_UNAVAILABLE }),
        reusedRuleSources: { readPeers, read: vi.fn<ReusedRuleSourcesPort["read"]>() },
        platform: PLATFORM,
      });
      const reusingRun: NamedEslintRunRequest = {
        ...RUN,
        repoRoot,
        installRoot,
        files: [aFile.value],
        trackedPaths: [aFile.value],
        uncheckedPaths: [],
        bindings: [
          {
            address: "team-only#max-params",
            ruleSet: { name: ruleSetNameOf("acme") },
            engine: "eslint",
            checkOptions: { kind: "piece" },
            pieceRoot: "/repo/rules/max-params",
            settings: { pluginNamespace: "acme", reuses: "typescript-eslint", rule: "max-params" },
            anchor: { kind: "file" },
            checkSettings: {},
            edition: firstEdition.value,
          },
        ],
      };

      const measured = await runnerModule.namedChecksRunner.run(reusingRun);

      expect({ measured, asked: readPeers.mock.calls }).toEqual({
        measured: {
          outcome: "failed",
          error: {
            kind: "toolchain-unavailable",
            peers: [ESLINT_PEER, PARSER_PEER, PLUGIN_PEER],
          },
        },
        asked: [[{ sources: ["typescript-eslint"] }]],
      });
    });

    it("names the typescript-eslint plugin too when a projection's check reuses it", async () => {
      const roots = everyOk({
        entries: [REPO_ROOT, INSTALL_ROOT] as const,
        resolve: createAbsoluteRoot,
      });
      assert(roots.outcome === "ok");
      const [repoRoot, installRoot] = roots.value;
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const aFile = createRepoPath("src/a.ts");
      assert(aFile.outcome === "ok");
      const readPeers = vi.fn<ReusedRuleSourcesPort["readPeers"]>().mockResolvedValue({
        outcome: "failed",
        error: { kind: "toolchain-unavailable", peers: [PLUGIN_PEER] },
      });
      const runnerModule = eslintRunnerModuleOver({
        toolchain: Promise.resolve({ outcome: "failed", error: ESLINT_AND_PARSER_UNAVAILABLE }),
        reusedRuleSources: { readPeers, read: vi.fn<ReusedRuleSourcesPort["read"]>() },
        platform: PLATFORM,
      });
      const reusingRun: NamedEslintRunRequest = {
        ...RUN,
        repoRoot,
        installRoot,
        files: [aFile.value],
        trackedPaths: [aFile.value],
        uncheckedPaths: [],
        bindings: [
          {
            address: "team-only#max-params",
            ruleSet: { name: ruleSetNameOf("acme") },
            engine: "eslint",
            checkOptions: { kind: "piece" },
            pieceRoot: "/repo/rules/max-params",
            settings: { pluginNamespace: "acme", reuses: "typescript-eslint", rule: "max-params" },
            anchor: { kind: "file" },
            checkSettings: {},
            edition: firstEdition.value,
          },
        ],
      };

      const projected = await runnerModule.namedChecksRunner.project(reusingRun);

      expect(projected).toEqual({
        outcome: "failed",
        error: {
          kind: "toolchain-unavailable",
          peers: [ESLINT_PEER, PARSER_PEER, PLUGIN_PEER],
        },
      });
    });

    it("names only eslint and its parser when no check's piece reuses typescript-eslint", async () => {
      const roots = everyOk({
        entries: [REPO_ROOT, INSTALL_ROOT] as const,
        resolve: createAbsoluteRoot,
      });
      assert(roots.outcome === "ok");
      const [repoRoot, installRoot] = roots.value;
      const aFile = createRepoPath("src/a.ts");
      assert(aFile.outcome === "ok");
      const readPeers = vi
        .fn<ReusedRuleSourcesPort["readPeers"]>()
        .mockResolvedValue({ outcome: "ok", value: null });
      const runnerModule = eslintRunnerModuleOver({
        toolchain: Promise.resolve({ outcome: "failed", error: ESLINT_AND_PARSER_UNAVAILABLE }),
        reusedRuleSources: { readPeers, read: vi.fn<ReusedRuleSourcesPort["read"]>() },
        platform: PLATFORM,
      });

      const measured = await runnerModule.namedChecksRunner.run({
        ...RUN,
        repoRoot,
        installRoot,
        files: [aFile.value],
        trackedPaths: [aFile.value],
        uncheckedPaths: [],
      });

      expect({ measured, asked: readPeers.mock.calls }).toEqual({
        measured: { outcome: "failed", error: ESLINT_AND_PARSER_UNAVAILABLE },
        asked: [[{ sources: [] }]],
      });
    });
  });
});
