import { assert, describe, expect, it, vi } from "vitest";

import type { NamedEslintRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import type { FileRemovalPort } from "../../../../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import type { VersionOneProjectionPlatform } from "../../../../application/ports/upgrade/version-one-projection-port.ts";
import type { AbsolutePath } from "../../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../domain/repository/changed-files.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../../../domain/rule-set/create-rule-set-name.ts";
import type { Edition } from "../../../../domain/rule-set/edition-types.ts";
import type { RuleSetName } from "../../../../domain/rule-set/identifier-types.ts";
import type { RunnerFailure, UnavailablePeer } from "../../../../domain/runner/runner-failure.ts";
import { everyOk } from "../../../../domain/settings/every-ok.ts";
import { createPathPort } from "../../../node/path-port.ts";
import { namedChecksRunnerModuleSchema } from "../../protocol/checks/checks-runner-module-schema.ts";
import { createEslintRunnerModule, type EslintRunnerModule } from "./eslint-runner-module.ts";
import type { ReusedRuleSourcesPort } from "./pieces/reused-rule-sources-port.ts";
import { createEslintProjectionFiles } from "./projection/projection-kinds.ts";
import { eslint9ToolchainModules } from "./toolchain/eslint-9/eslint-9-engine.ts";
import type { CreateEslint } from "./toolchain/eslint-instance.ts";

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
  error: [{ kind: "runner-invalid-output", detail: "eslint could not be loaded" }],
} as const;

const NOTHING_TO_RUN = {
  files: [],
  trackedPaths: [],
  uncheckedPaths: [],
  answered: [],
  declaredConfigRoots: [],
  declaredConfigLookup: undefined,
  testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
  layers: [],
  generated: [],
  fixtures: [],
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
  bindings: [],
} as const;

const UNREAD_SOURCES: ReusedRuleSourcesPort = {
  readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
  read: vi.fn<ReusedRuleSourcesPort["read"]>(),
};

describe("createEslintRunnerModule", () => {
  it("makes a runner module core accepts, with the version 1 projection operations beside it", () => {
    const runnerModule = createEslintRunnerModule({
      toolchain: Promise.resolve(UNLOADED),
      reusedRuleSources: UNREAD_SOURCES,
      platform: PLATFORM,
      projectionFiles: createEslintProjectionFiles(),
    });

    const parsed = namedChecksRunnerModuleSchema.safeParse(runnerModule.namedChecksRunner);

    expect(parsed).toEqual({
      success: true,
      data: {
        fileScope: "typescript",
        projectedKinds: ["config-override", "inline-disable"],
        run: expect.any(Function),
        conform: expect.any(Function),
        project: expect.any(Function),
      },
    });
  });

  it("runs under named configuration files once the toolchain loads, giving the measurement", async () => {
    const roots = everyOk({ entries: ["/repo", "/install"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const disciplinesEslint = createRepoPath("disciplines.eslint.mjs");
    assert(disciplinesEslint.outcome === "ok");
    const typescriptParser = await eslint9ToolchainModules.typescriptParser();
    const runnerModule = createEslintRunnerModule({
      toolchain: Promise.resolve({
        outcome: "ok",
        value: {
          eslintVersion: "9.39.0",
          boundary: {
            nearestLookup: { flags: [] },
            reportDataOf: () => undefined,
            declarationText: "export default [];",
          },
          typescriptParser,
          createEslint: vi.fn<CreateEslint>(),
        },
      }),
      reusedRuleSources: UNREAD_SOURCES,
      platform: PLATFORM,
      projectionFiles: createEslintProjectionFiles(),
    });

    const measured = await runnerModule.namedConfigurationRun({
      run: { ...NOTHING_TO_RUN, repoRoot, installRoot },
      names: {
        settingsFile: "disciplines.json",
        configuration: disciplinesEslint.value,
        ruleIds: new Map(),
        packageFiles: [],
      },
    });

    expect(measured).toStrictEqual({
      outcome: "ok",
      value: {
        report: {
          hits: [],
          inapplicable: [],
          measured: [],
          misnamedRuleIds: [],
          nativeExceptions: [],
          nestedConfigurations: [],
          projection: "current",
          slices: [],
          unprojectedFolders: [],
        },
        unappliedSlices: [],
      },
    });
  });

  it("gives the toolchain's load failure from a run under named configuration files", async () => {
    const roots = everyOk({ entries: ["/repo", "/install"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const disciplinesEslint = createRepoPath("disciplines.eslint.mjs");
    assert(disciplinesEslint.outcome === "ok");
    const readPeers = vi
      .fn<ReusedRuleSourcesPort["readPeers"]>()
      .mockResolvedValue({ outcome: "ok", value: null });
    const runnerModule = createEslintRunnerModule({
      toolchain: Promise.resolve(UNLOADED),
      reusedRuleSources: { readPeers, read: vi.fn<ReusedRuleSourcesPort["read"]>() },
      platform: PLATFORM,
      projectionFiles: createEslintProjectionFiles(),
    });

    const measured = await runnerModule.namedConfigurationRun({
      run: { ...NOTHING_TO_RUN, repoRoot, installRoot },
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
      found: { state: "not-installed" },
    };

    const PARSER_PEER: UnavailablePeer = {
      packageName: "@typescript-eslint/parser",
      peer: "optional",
      supported: "^8.58.0",
      found: { state: "not-installed" },
    };

    const PLUGIN_PEER: UnavailablePeer = {
      packageName: "@typescript-eslint/eslint-plugin",
      peer: "optional",
      supported: "^8.58.0",
      found: { state: "not-installed" },
    };

    const ESLINT_AND_PARSER_UNAVAILABLE: RunnerFailure = {
      kind: "toolchain-unavailable",
      peers: [ESLINT_PEER, PARSER_PEER],
    };

    const UNPARSEABLE_REUSES: RunnerFailure = {
      kind: "piece-invalid",
      pieceRoot: "/repo/rules/max-params",
      detail:
        "✖ Invalid discriminator value. Expected 'undefined' | 'eslint' | 'typescript-eslint'\n  → at reuses",
    };

    const RUN = {
      answered: [],
      declaredConfigRoots: [],
      declaredConfigLookup: undefined,
      testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
      layers: [],
      generated: [],
      fixtures: [],
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      uncheckedPaths: [],
      projectionKind: "mjs",
      bindings: [],
    } satisfies Omit<NamedEslintRunRequest, "files" | "trackedPaths" | "repoRoot" | "installRoot">;

    const createTeamCheckRun = (request: {
      readonly repoRoot: AbsolutePath;
      readonly installRoot: AbsolutePath;
      readonly file: RepoPath;
      readonly ruleSet: RuleSetName;
      readonly edition: Edition;
      readonly engine: "eslint" | "oxlint";
      readonly reuses: string;
    }): NamedEslintRunRequest => {
      return {
        ...RUN,
        repoRoot: request.repoRoot,
        installRoot: request.installRoot,
        files: [request.file],
        trackedPaths: [request.file],
        checks: [
          {
            name: "max-params",
            symptom: { ruleSet: { name: request.ruleSet }, name: "team-only", title: "Team only" },
            engines: [{ name: request.engine }],
          },
        ],
        bindings: [
          {
            address: "team-only#max-params",
            ruleSet: { name: request.ruleSet },
            engine: request.engine,
            checkOptions: { kind: "piece" },
            pieceRoot: "/repo/rules/max-params",
            settings: { pluginNamespace: "acme", reuses: request.reuses, rule: "max-params" },
            anchor: { kind: "file" },
            checkSettings: {},
            edition: request.edition,
          },
        ],
      };
    };

    const createUnavailableToolchainModule = (
      readPeers: ReusedRuleSourcesPort["readPeers"],
    ): EslintRunnerModule =>
      createEslintRunnerModule({
        toolchain: Promise.resolve({ outcome: "failed", error: [ESLINT_AND_PARSER_UNAVAILABLE] }),
        reusedRuleSources: { readPeers, read: vi.fn<ReusedRuleSourcesPort["read"]>() },
        platform: PLATFORM,
        projectionFiles: createEslintProjectionFiles(),
      });

    it("names the typescript-eslint plugin too when a selected check's piece reuses it", async () => {
      const acmeRuleSet = createRuleSetName("acme");
      assert(acmeRuleSet.outcome === "ok");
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
        error: [{ kind: "toolchain-unavailable", peers: [PLUGIN_PEER] }],
      });
      const runnerModule = createUnavailableToolchainModule(readPeers);
      const reusingRun = createTeamCheckRun({
        repoRoot,
        installRoot,
        file: aFile.value,
        ruleSet: acmeRuleSet.value,
        edition: firstEdition.value,
        engine: "eslint",
        reuses: "typescript-eslint",
      });

      const measured = await runnerModule.namedChecksRunner.run(reusingRun);

      expect({ measured, asked: readPeers.mock.calls }).toEqual({
        measured: {
          outcome: "failed",
          error: [
            {
              kind: "toolchain-unavailable",
              peers: [ESLINT_PEER, PARSER_PEER, PLUGIN_PEER],
            },
          ],
        },
        asked: [[{ sources: ["typescript-eslint"] }]],
      });
    });

    it("names the typescript-eslint plugin too when a configuration run's check reuses it", async () => {
      const acmeRuleSet = createRuleSetName("acme");
      assert(acmeRuleSet.outcome === "ok");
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
      const configuration = createRepoPath("hone.eslint.mjs");
      assert(configuration.outcome === "ok");
      const readPeers = vi.fn<ReusedRuleSourcesPort["readPeers"]>().mockResolvedValue({
        outcome: "failed",
        error: [{ kind: "toolchain-unavailable", peers: [PLUGIN_PEER] }],
      });
      const runnerModule = createUnavailableToolchainModule(readPeers);
      const reusingRun = createTeamCheckRun({
        repoRoot,
        installRoot,
        file: aFile.value,
        ruleSet: acmeRuleSet.value,
        edition: firstEdition.value,
        engine: "eslint",
        reuses: "typescript-eslint",
      });

      const measured = await runnerModule.namedConfigurationRun({
        run: reusingRun,
        names: {
          settingsFile: "hone.config.json",
          configuration: configuration.value,
          ruleIds: new Map(),
          packageFiles: [],
        },
      });

      expect({ measured, asked: readPeers.mock.calls }).toEqual({
        measured: {
          outcome: "failed",
          error: [
            {
              kind: "toolchain-unavailable",
              peers: [ESLINT_PEER, PARSER_PEER, PLUGIN_PEER],
            },
          ],
        },
        asked: [[{ sources: ["typescript-eslint"] }]],
      });
    });

    it("names the typescript-eslint plugin too when a projection's check reuses it", async () => {
      const acmeRuleSet = createRuleSetName("acme");
      assert(acmeRuleSet.outcome === "ok");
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
      const runnerModule = createUnavailableToolchainModule(
        vi.fn<ReusedRuleSourcesPort["readPeers"]>().mockResolvedValue({
          outcome: "failed",
          error: [{ kind: "toolchain-unavailable", peers: [PLUGIN_PEER] }],
        }),
      );
      const reusingRun = createTeamCheckRun({
        repoRoot,
        installRoot,
        file: aFile.value,
        ruleSet: acmeRuleSet.value,
        edition: firstEdition.value,
        engine: "eslint",
        reuses: "typescript-eslint",
      });

      const projected = await runnerModule.namedChecksRunner.project(reusingRun);

      expect(projected).toEqual({
        outcome: "failed",
        error: [
          {
            kind: "toolchain-unavailable",
            peers: [ESLINT_PEER, PARSER_PEER, PLUGIN_PEER],
          },
        ],
      });
    });

    it("asks for no source a check of another engine reuses", async () => {
      const acmeRuleSet = createRuleSetName("acme");
      assert(acmeRuleSet.outcome === "ok");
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
      const readPeers = vi
        .fn<ReusedRuleSourcesPort["readPeers"]>()
        .mockResolvedValue({ outcome: "ok", value: null });
      const runnerModule = createUnavailableToolchainModule(readPeers);
      const otherEngineRun = createTeamCheckRun({
        repoRoot,
        installRoot,
        file: aFile.value,
        ruleSet: acmeRuleSet.value,
        edition: firstEdition.value,
        engine: "oxlint",
        reuses: "typescript-eslint",
      });

      const measured = await runnerModule.namedChecksRunner.run(otherEngineRun);

      expect({ measured, asked: readPeers.mock.calls }).toEqual({
        measured: { outcome: "failed", error: [ESLINT_AND_PARSER_UNAVAILABLE] },
        asked: [[{ sources: [] }]],
      });
    });

    it("fails naming a check binding's unparseable settings, and asks for no source", async () => {
      const acmeRuleSet = createRuleSetName("acme");
      assert(acmeRuleSet.outcome === "ok");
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
      const readPeers = vi.fn<ReusedRuleSourcesPort["readPeers"]>();
      const runnerModule = createUnavailableToolchainModule(readPeers);
      const unparseableRun = createTeamCheckRun({
        repoRoot,
        installRoot,
        file: aFile.value,
        ruleSet: acmeRuleSet.value,
        edition: firstEdition.value,
        engine: "eslint",
        reuses: "stylelint",
      });

      const measured = await runnerModule.namedChecksRunner.run(unparseableRun);

      expect({ measured, asked: readPeers.mock.calls }).toEqual({
        measured: {
          outcome: "failed",
          error: [ESLINT_AND_PARSER_UNAVAILABLE, UNPARSEABLE_REUSES],
        },
        asked: [],
      });
    });

    it("reports a shadowed toolchain ahead of a check binding's unparseable settings", async () => {
      const acmeRuleSet = createRuleSetName("acme");
      assert(acmeRuleSet.outcome === "ok");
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
      const shadowed: RunnerFailure = {
        kind: "toolchain-shadowed",
        packageName: "eslint",
        location: "/repo/node_modules/@hailstails/hone/node_modules/eslint/lib/api.js",
        installRoot: "/repo/node_modules/@hailstails/hone",
      };
      const runnerModule = createEslintRunnerModule({
        toolchain: Promise.resolve({ outcome: "failed", error: [shadowed] }),
        reusedRuleSources: {
          readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
          read: vi.fn<ReusedRuleSourcesPort["read"]>(),
        },
        platform: PLATFORM,
        projectionFiles: createEslintProjectionFiles(),
      });
      const unparseableRun = createTeamCheckRun({
        repoRoot,
        installRoot,
        file: aFile.value,
        ruleSet: acmeRuleSet.value,
        edition: firstEdition.value,
        engine: "eslint",
        reuses: "stylelint",
      });

      const measured = await runnerModule.namedChecksRunner.run(unparseableRun);

      expect(measured).toEqual({
        outcome: "failed",
        error: [shadowed, UNPARSEABLE_REUSES],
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
      const runnerModule = createEslintRunnerModule({
        toolchain: Promise.resolve({ outcome: "failed", error: [ESLINT_AND_PARSER_UNAVAILABLE] }),
        reusedRuleSources: { readPeers, read: vi.fn<ReusedRuleSourcesPort["read"]>() },
        platform: PLATFORM,
        projectionFiles: createEslintProjectionFiles(),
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
        measured: { outcome: "failed", error: [ESLINT_AND_PARSER_UNAVAILABLE] },
        asked: [[{ sources: [] }]],
      });
    });
  });
});

const REFUSED_PROJECTION_FILES = {
  outcome: "failed",
  error: { kind: "tool-failed", detail: "hone.eslint.mjs: not a repo-relative path" },
} as const;

const VERSION_ONE_PLATFORM = {
  fileText: {
    exists: () => "absent",
    read: ({ path }: { readonly path: string }) => ({
      outcome: "failed",
      error: { kind: "unreadable", path, detail: "absent" },
    }),
    write: vi.fn<FileTextPort["write"]>(),
  },
  fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
  moduleExtension: ".ts",
} satisfies VersionOneProjectionPlatform;

describe("createEslintRunnerModule, over the projection files it is handed", () => {
  it("binds the version 1 projection operations to the version 1 projection file it is handed", async () => {
    const roots = everyOk({ entries: ["/repo", "/install"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = createEslintProjectionFiles();
    const versionOne = createRepoPath("config/team.eslint.mjs");
    assert(built.outcome === "ok");
    assert(versionOne.outcome === "ok");
    const runnerModule = createEslintRunnerModule({
      toolchain: Promise.resolve(UNLOADED),
      reusedRuleSources: UNREAD_SOURCES,
      platform: PLATFORM,
      projectionFiles: { outcome: "ok", value: { ...built.value, versionOne: versionOne.value } },
    });
    const projection = runnerModule.versionOneProjectionOver(VERSION_ONE_PLATFORM);

    const inspection = await projection.inspect({
      repoRoot,
      installRoot,
      declaredConfigRoots: [],
      trackedPaths: [],
      clauses: [],
      records: [],
    });

    expect(inspection).toEqual({
      outcome: "ok",
      value: { files: ["config/team.eslint.mjs"], clauseRuleIds: [] },
    });
  });

  it("gives the refusal of a projection file from a run, ahead of the toolchain's load", async () => {
    const roots = everyOk({ entries: ["/repo", "/install"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const readPeers = vi
      .fn<ReusedRuleSourcesPort["readPeers"]>()
      .mockResolvedValue({ outcome: "ok", value: null });
    const runnerModule = createEslintRunnerModule({
      toolchain: Promise.resolve(UNLOADED),
      reusedRuleSources: { readPeers, read: vi.fn<ReusedRuleSourcesPort["read"]>() },
      platform: PLATFORM,
      projectionFiles: REFUSED_PROJECTION_FILES,
    });

    const measured = await runnerModule.namedChecksRunner.run({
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
      fixtures: [],
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      projectionKind: "mjs",
      bindings: [],
    });

    expect(measured).toStrictEqual({
      outcome: "failed",
      error: [REFUSED_PROJECTION_FILES.error],
    });
  });

  it("gives the refusal of a projection file from a projection, ahead of the toolchain's load", async () => {
    const roots = everyOk({ entries: ["/repo", "/install"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const readPeers = vi
      .fn<ReusedRuleSourcesPort["readPeers"]>()
      .mockResolvedValue({ outcome: "ok", value: null });
    const runnerModule = createEslintRunnerModule({
      toolchain: Promise.resolve(UNLOADED),
      reusedRuleSources: { readPeers, read: vi.fn<ReusedRuleSourcesPort["read"]>() },
      platform: PLATFORM,
      projectionFiles: REFUSED_PROJECTION_FILES,
    });

    const projected = await runnerModule.namedChecksRunner.project({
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
      fixtures: [],
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      projectionKind: "mjs",
      bindings: [],
    });

    expect(projected).toStrictEqual({
      outcome: "failed",
      error: [REFUSED_PROJECTION_FILES.error],
    });
  });

  it("gives the refusal of a projection file from a run under named configuration files", async () => {
    const roots = everyOk({ entries: ["/repo", "/install"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const configuration = createRepoPath("hone.eslint.mjs");
    assert(configuration.outcome === "ok");
    const readPeers = vi
      .fn<ReusedRuleSourcesPort["readPeers"]>()
      .mockResolvedValue({ outcome: "ok", value: null });
    const runnerModule = createEslintRunnerModule({
      toolchain: Promise.resolve(UNLOADED),
      reusedRuleSources: { readPeers, read: vi.fn<ReusedRuleSourcesPort["read"]>() },
      platform: PLATFORM,
      projectionFiles: REFUSED_PROJECTION_FILES,
    });

    const measured = await runnerModule.namedConfigurationRun({
      run: { ...NOTHING_TO_RUN, repoRoot, installRoot },
      names: {
        settingsFile: "hone.config.json",
        configuration: configuration.value,
        ruleIds: new Map(),
        packageFiles: [],
      },
    });

    expect(measured).toStrictEqual({
      outcome: "failed",
      error: [REFUSED_PROJECTION_FILES.error],
    });
  });

  it("gives the refusal of a projection file from every version 1 projection operation", async () => {
    const roots = everyOk({ entries: ["/repo", "/install"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const versionOneFile = createRepoPath("disciplines.eslint.mjs");
    assert(versionOneFile.outcome === "ok");
    const runnerModule = createEslintRunnerModule({
      toolchain: Promise.resolve(UNLOADED),
      reusedRuleSources: UNREAD_SOURCES,
      platform: PLATFORM,
      projectionFiles: REFUSED_PROJECTION_FILES,
    });
    const projection = runnerModule.versionOneProjectionOver(VERSION_ONE_PLATFORM);
    const request = {
      repoRoot,
      installRoot,
      declaredConfigRoots: [],
      trackedPaths: [],
      clauses: [],
      records: [],
    };

    const inspected = await projection.inspect(request);
    const prepared = await projection.prepare(request);
    const mapped = await projection.mapImportsToVersionTwo({
      projection: request,
      file: versionOneFile.value,
      text: "export default [];\n",
    });

    expect([inspected, prepared, mapped]).toStrictEqual([
      { outcome: "failed", error: [REFUSED_PROJECTION_FILES.error] },
      { outcome: "failed", error: [REFUSED_PROJECTION_FILES.error] },
      { outcome: "failed", error: [REFUSED_PROJECTION_FILES.error] },
    ]);
  });
});
