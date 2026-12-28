import { assert, describe, expect, it, vi } from "vitest";

import type { RunnerModuleOf } from "../application/ports/engine/runner-location.ts";
import type { DirectoryRemovalPort } from "../application/ports/file-system/directory-removal-port.ts";
import type { EntryKindPort } from "../application/ports/file-system/entry-kind-port.ts";
import type { FileCreationPort } from "../application/ports/file-system/file-creation-port.ts";
import type { FileRemovalPort } from "../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { GitCommitPort } from "../application/ports/git-commit-port.ts";
import type { GitPort, GitTreePort } from "../application/ports/git-port.ts";
import type { ModuleLoad } from "../application/ports/host/module-loader-port.ts";
import type { SettingsSourcesOf } from "../application/ports/settings-sources.ts";
import { createBaseStage } from "../application/run/base-stages.ts";
import type { VersionTwoStages } from "../application/run/version-two-run.ts";
import { createFindingCounts } from "../domain/records/answering/finding-counts.ts";
import type { ListedEntry } from "../domain/repository/listed-entry.ts";
import type { RepoPath } from "../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../domain/repository/repo-path.ts";
import type { EngineId } from "../domain/rule-set/identifier-types.ts";
import { absolutePathSchema } from "../infrastructure/content-files/absolute-path.ts";
import {
  createChecksRunnerPorts,
  createRequestChecksRunner,
} from "../infrastructure/engines/eslint/runner/checks-runner/checks-runner.ts";
import { createEslintPort } from "../infrastructure/engines/eslint/runner/eslint-port/surface-port.ts";
import { ESLINT_PROJECTED_KINDS } from "../infrastructure/engines/eslint/runner/eslint-runner-module.ts";
import {
  createEslintProjectionFiles,
  type EslintProjectionFiles,
} from "../infrastructure/engines/eslint/runner/projection/projection-kinds.ts";
import {
  defaultEslintToolchainPeers,
  loadEslintToolchain,
} from "../infrastructure/engines/eslint/runner/toolchain/eslint-toolchain.ts";
import { createReusedRuleSourcesPort } from "../infrastructure/engines/eslint/runner/toolchain/reused-rule-sources.ts";
import { toolchainBoundNamedChecksRunner } from "../infrastructure/engines/protocol/toolchain/toolchain-bound-runner.ts";
import { createWalkerRunner } from "../infrastructure/engines/walker/runner/create-walker-runner.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../infrastructure/engines/walker/runner/toolchain/typescript-toolchain.ts";
import { createSettingsSources } from "../infrastructure/hone-config-file/settings-sources.ts";
import { createDefaultFileRemovalPort } from "../infrastructure/node/file-system/file-removal-port.ts";
import { createDefaultDirectoryPort } from "../infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../infrastructure/node/file-system/file-text-port.ts";
import { installFormOf } from "../infrastructure/node/modules/install-layout.ts";
import { createDefaultModuleLoaderPort } from "../infrastructure/node/modules/module-loader-port.ts";
import type { PackageLocationPort } from "../infrastructure/node/modules/package-location-port.ts";
import { createDefaultPathPort } from "../infrastructure/node/path-port.ts";
import type { ExecutionPort } from "../infrastructure/node/process/execution-port.ts";
import { runVersionTwoCheck } from "../operations/check/version-two-check-command.ts";
import { createToolPorts } from "./installed-ports.ts";
import { createRunnerEngines } from "./runner-engines.ts";
import type { ToolPaths } from "./tool-ports.ts";

const ABSENT_ENTRY_KIND: EntryKindPort = { kindOf: () => "absent" };

const path = createDefaultPathPort({});
const INSTALL_ROOT = absolutePathSchema.parse(
  path.join({ segments: [import.meta.dirname, "../.."] }),
);
const REPO_ROOT = absolutePathSchema.parse(
  path.join({ segments: [INSTALL_ROOT, "in-memory-single-engine-repository"] }),
);

const NAMING_CONVENTION = {
  name: "naming-convention",
  symptom: { ruleSet: "hone", name: "name-off-its-casing" },
};

const NOT_RUNNING_NAMING_CONVENTION = `{
  "version": 2,
  "ruleSets": {},
  "checks": {
    "shorthand-name#identifier-names": "walker",
    "name-off-its-casing#naming-convention": "not-run"
  }
}`;

const disk = createDefaultFileTextPort({});

const SOURCE_FILES: FileTextPort = {
  read: vi.fn<FileTextPort["read"]>().mockReturnValue({
    outcome: "ok",
    value: "export const greetingFor = (visitorName: string): string => visitorName.trim();\n",
  }),
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
  write: vi.fn<FileTextPort["write"]>(),
};

const createFileSettingsSources = createSettingsSources;

const createFixtureSettings =
  (text: string): SettingsSourcesOf =>
  (options) => ({
    ...createFileSettingsSources(options),
    settingsFile: createFileSettingsSources({
      ...options,
      fileText: {
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: text }),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        write: vi.fn<FileTextPort["write"]>(),
      },
    }).settingsFile,
  });

const createGit = (tracked: readonly ListedEntry[]): GitPort => ({
  trackedEntries: vi.fn<GitPort["trackedEntries"]>().mockReturnValue({
    outcome: "ok",
    value: tracked,
  }),
  entriesNotInGit: vi.fn().mockReturnValue({ outcome: "ok", value: [] }),
  changedSince: vi.fn<GitPort["changedSince"]>(),
  textInBase: vi.fn<GitPort["textInBase"]>(),
  renamedSince: vi.fn<GitPort["renamedSince"]>(),
});

const eslintNotInstalled: PackageLocationPort = {
  installRoot: INSTALL_ROOT,
  installForm: "package",
  locate: vi.fn<PackageLocationPort["locate"]>().mockReturnValue({
    outcome: "failed",
    error: { kind: "not-a-file-url", url: "missing-peer", detail: "package is not installed" },
  }),
};

const ESLINT_PEERS_NOT_INSTALLED = {
  modules: defaultEslintToolchainPeers({ installRoot: INSTALL_ROOT, installForm: "source" })
    .modules,
  location: eslintNotInstalled,
};

const createEslintRunnerWithoutPeers = (request: {
  readonly projectionFiles: EslintProjectionFiles;
}) =>
  toolchainBoundNamedChecksRunner({
    fileScope: "tracked",
    toolchain: loadEslintToolchain({ peers: ESLINT_PEERS_NOT_INSTALLED }),
    projectedKinds: ESLINT_PROJECTED_KINDS,
    runnerOf: (toolchain) => {
      const platform = {
        fileText: SOURCE_FILES,
        fileRemoval: createDefaultFileRemovalPort({}),
        modules: createDefaultModuleLoaderPort({}),
        path,
        eslint: createEslintPort({
          toolchain,
          reusedRuleSources: createReusedRuleSourcesPort(ESLINT_PEERS_NOT_INSTALLED),
        }),
        moduleExtension: ".ts",
      } as const;
      return createRequestChecksRunner({
        platform,
        ports: createChecksRunnerPorts(platform),
        projectionFiles: request.projectionFiles,
      });
    },
  });

const createFixtureWalker = () =>
  toolchainBoundNamedChecksRunner({
    fileScope: "typescript",
    toolchain: loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: INSTALL_ROOT,
        installForm: installFormOf({ moduleExtension: ".ts" }),
      }),
    }),
    projectedKinds: ["inline-disable"],
    runnerOf: (parse) =>
      createWalkerRunner({
        fileText: SOURCE_FILES,
        modules: createDefaultModuleLoaderPort({}),
        path,
        parse,
        entryKind: ABSENT_ENTRY_KIND,
      }),
  });

const ESLINT_UNLOADABLE: ModuleLoad = {
  outcome: "failed",
  error: {
    kind: "module-unloadable",
    path: "eslint/runner.ts",
    detail: "ESLint runner is unavailable to the fixture",
  },
};

const createEslintWithoutPeers = (request: {
  readonly projectionFiles: EslintProjectionFiles;
}): ModuleLoad => ({
  outcome: "ok",
  value: { namedChecksRunner: createEslintRunnerWithoutPeers(request) },
});

const createFixtureRunnerLoader = (eslint: ModuleLoad): RunnerModuleOf => {
  const replies: Readonly<Record<EngineId, ModuleLoad>> = {
    walker: { outcome: "ok", value: { namedChecksRunner: createFixtureWalker() } },
    eslint,
    oxlint: {
      outcome: "failed",
      error: {
        kind: "module-unloadable",
        path: "oxlint/runner.ts",
        detail: "Oxlint runner is unavailable to the fixture",
      },
    },
    review: {
      outcome: "failed",
      error: {
        kind: "module-unloadable",
        path: "review/runner.ts",
        detail: "Review runner is unavailable to the fixture",
      },
    },
  };
  return async ({ engine }) => replies[engine];
};

const createFixturePorts = (
  paths: ToolPaths & { readonly settingsFile: RepoPath; readonly greeting: RepoPath },
) => {
  const {
    settingsFile,
    greeting,
    recordsFolder,
    versionOneSettingsFile,
    exceptionsFile,
    exceptionsFolder,
  } = paths;
  return createToolPorts({
    settingsFile,
    path,
    fileText: disk,
    modules: createDefaultModuleLoaderPort({}),
    git: createGit([
      { kind: "file", path: settingsFile },
      { kind: "file", path: greeting },
    ]),
    gitTree: {
      pathsAt: vi.fn<GitTreePort["pathsAt"]>().mockReturnValue({ outcome: "ok", value: [] }),
    },
    gitCommit: {
      readCommit: vi.fn<GitCommitPort["readCommit"]>(),
      readMergeBase: vi.fn<GitCommitPort["readMergeBase"]>(),
    },
    directory: createDefaultDirectoryPort({}),
    fileCreation: { createNew: vi.fn<FileCreationPort["createNew"]>() },
    fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
    directoryRemoval: { removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>() },
    entryKind: ABSENT_ENTRY_KIND,
    measurementExecution: { run: vi.fn<ExecutionPort<"passed-through", "opened">["run"]>() },
    recordsFolder,
    versionOneSettingsFile,
    exceptionsFile,
    exceptionsFolder,
  });
};

const runCheck = (request: {
  readonly eslint: ModuleLoad;
  readonly settings: string;
  readonly paths: Parameters<typeof createFixturePorts>[0];
}) => {
  const { settingsFile, greeting } = request.paths;
  const fixturePorts = createFixturePorts(request.paths);
  const stages = fixturePorts.stagesOver({
    ports: {
      ...fixturePorts,
      ...createRunnerEngines({ runnerModuleOf: createFixtureRunnerLoader(request.eslint) }),
      settingsSourcesOf: createFixtureSettings(request.settings),
    },
    locations: {
      repoRoot: REPO_ROOT,
      installRoot: INSTALL_ROOT,
      moduleExtension: ".ts",
    },
  });
  return runVersionTwoCheck({
    stages: {
      ...stages,
      base: createBaseStage({ git: fixturePorts.gitCommit, repoRoot: REPO_ROOT }),
      tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
        outcome: "ok",
        value: {
          tree: { tracked: [settingsFile, greeting], unchecked: [], declaredConfigRoots: [] },
          nestedRepositories: [],
          unmatchedExcludes: [],
          unmatchedFixtures: [],
          fixtureFiles: [],
        },
      }),
    },
    requested: { kind: "given", base: { kind: "none" } },
    arguments: { reportOutput: undefined, forfeiture: undefined, typedChecks: undefined },
  });
};

const FILENAME_CASE = {
  name: "filename-case",
  symptom: { ruleSet: "hone", name: "name-off-its-casing" },
};

const WHOLE_WALKER_ONLY_REPORT = {
  editions: [],
  forfeitures: [],
  "projection-problems": [],
  excluded: [],
  fixtures: [],
  "nested-repositories": [],
  "not-in-git": [],
  "left-to-review": [],
  answered: [],
  held: [],
  unjudged: [],
  forfeited: [],
  unrecorded: [],
  debtCounts: [],
  debtFindingCounts: createFindingCounts({ findings: [] }),
  misnamed: [],
  paid: [],
  judged: "touched-debt",
  "settings-notes": [],
  "record-notes": [],
  carried: [],
  symptoms: [],
  findings: [],
  stale: [],
  refused: [],
  unmeasured: [],
  assessment: [],
};

describe("adopting named checks with an ESLint check adopted but not run, and no ESLint installed", () => {
  it("passes as a whole assessment with no ESLint peer resolvable, listing the check as not run", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const greeting = createRepoPath("src/greeting.ts");
    assert(greeting.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const versionOneSettingsFile = createRepoPath("disciplines.json");
    assert(versionOneSettingsFile.outcome === "ok");
    const exceptionsFile = createRepoPath("discipline-exceptions.json");
    assert(exceptionsFile.outcome === "ok");
    const exceptionsFolder = createRepoPath("discipline-exceptions");
    assert(exceptionsFolder.outcome === "ok");

    const checked = await runCheck({
      eslint: createEslintWithoutPeers({ projectionFiles }),
      settings: NOT_RUNNING_NAMING_CONVENTION,
      paths: {
        settingsFile: settingsFile.value,
        greeting: greeting.value,
        recordsFolder: recordsFolder.value,
        versionOneSettingsFile: versionOneSettingsFile.value,
        exceptionsFile: exceptionsFile.value,
        exceptionsFolder: exceptionsFolder.value,
      },
    });

    assert(checked.outcome === "ok");
    expect(checked.value.report).toEqual({
      ...WHOLE_WALKER_ONLY_REPORT,
      "not-adopted": [],
      "not-run": [NAMING_CONVENTION],
      available: [FILENAME_CASE],
    });
  });

  it("never loads the ESLint engine's module", async () => {
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const greeting = createRepoPath("src/greeting.ts");
    assert(greeting.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const versionOneSettingsFile = createRepoPath("disciplines.json");
    assert(versionOneSettingsFile.outcome === "ok");
    const exceptionsFile = createRepoPath("discipline-exceptions.json");
    assert(exceptionsFile.outcome === "ok");
    const exceptionsFolder = createRepoPath("discipline-exceptions");
    assert(exceptionsFolder.outcome === "ok");

    const checked = await runCheck({
      eslint: ESLINT_UNLOADABLE,
      settings: NOT_RUNNING_NAMING_CONVENTION,
      paths: {
        settingsFile: settingsFile.value,
        greeting: greeting.value,
        recordsFolder: recordsFolder.value,
        versionOneSettingsFile: versionOneSettingsFile.value,
        exceptionsFile: exceptionsFile.value,
        exceptionsFolder: exceptionsFolder.value,
      },
    });

    assert(checked.outcome === "ok");
    expect(checked.value.report).toEqual({
      ...WHOLE_WALKER_ONLY_REPORT,
      "not-adopted": [],
      "not-run": [NAMING_CONVENTION],
      available: [FILENAME_CASE],
    });
  });
});

describe("adopting named checks with an ESLint check not adopted, and no ESLint installed", () => {
  it("passes as a whole assessment with no ESLint peer, listing the check as not adopted", async () => {
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const greeting = createRepoPath("src/greeting.ts");
    assert(greeting.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const versionOneSettingsFile = createRepoPath("disciplines.json");
    assert(versionOneSettingsFile.outcome === "ok");
    const exceptionsFile = createRepoPath("discipline-exceptions.json");
    assert(exceptionsFile.outcome === "ok");
    const exceptionsFolder = createRepoPath("discipline-exceptions");
    assert(exceptionsFolder.outcome === "ok");

    const checked = await runCheck({
      eslint: ESLINT_UNLOADABLE,
      settings: `{
  "version": 2,
  "ruleSets": {},
  "checks": {
    "shorthand-name#identifier-names": "walker",
    "name-off-its-casing#naming-convention": "not-adopted"
  }
}`,
      paths: {
        settingsFile: settingsFile.value,
        greeting: greeting.value,
        recordsFolder: recordsFolder.value,
        versionOneSettingsFile: versionOneSettingsFile.value,
        exceptionsFile: exceptionsFile.value,
        exceptionsFolder: exceptionsFolder.value,
      },
    });

    assert(checked.outcome === "ok");
    expect(checked.value.report).toEqual({
      ...WHOLE_WALKER_ONLY_REPORT,
      "not-adopted": [NAMING_CONVENTION],
      "not-run": [],
      available: [FILENAME_CASE],
    });
  });
});

describe("an ESLint check in named settings, and no ESLint installed", () => {
  it("fails when the ESLint check runs, because the ESLint engine needs its peers", async () => {
    const projectionFiles = createEslintProjectionFiles();
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const greeting = createRepoPath("src/greeting.ts");
    assert(greeting.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const versionOneSettingsFile = createRepoPath("disciplines.json");
    assert(versionOneSettingsFile.outcome === "ok");
    const exceptionsFile = createRepoPath("discipline-exceptions.json");
    assert(exceptionsFile.outcome === "ok");
    const exceptionsFolder = createRepoPath("discipline-exceptions");
    assert(exceptionsFolder.outcome === "ok");

    const checked = await runCheck({
      eslint: createEslintWithoutPeers({ projectionFiles }),
      settings: `{
  "version": 2,
  "ruleSets": {},
  "checks": {
    "shorthand-name#identifier-names": "walker",
    "name-off-its-casing#naming-convention": "eslint"
  }
}`,
      paths: {
        settingsFile: settingsFile.value,
        greeting: greeting.value,
        recordsFolder: recordsFolder.value,
        versionOneSettingsFile: versionOneSettingsFile.value,
        exceptionsFile: exceptionsFile.value,
        exceptionsFolder: exceptionsFolder.value,
      },
    });

    expect(checked).toEqual({
      outcome: "failed",
      error: {
        context: "engines",
        failure: {
          kind: "engine-failed",
          engine: "eslint",
          failures: [
            {
              kind: "toolchain-unavailable",
              peers: [
                {
                  packageName: "eslint",
                  peer: "optional",
                  supported: "^9.39.5 || ^10.15.0",
                  found: { state: "unloadable", detail: "missing-peer (package is not installed)" },
                },
                {
                  packageName: "@typescript-eslint/parser",
                  peer: "optional",
                  supported: "^8.58.0",
                  found: { state: "unloadable", detail: "missing-peer (package is not installed)" },
                },
              ],
            },
          ],
        },
      },
    });
  });

  it("lists an omitted sibling check as available without loading ESLint", async () => {
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const greeting = createRepoPath("src/greeting.ts");
    assert(greeting.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const versionOneSettingsFile = createRepoPath("disciplines.json");
    assert(versionOneSettingsFile.outcome === "ok");
    const exceptionsFile = createRepoPath("discipline-exceptions.json");
    assert(exceptionsFile.outcome === "ok");
    const exceptionsFolder = createRepoPath("discipline-exceptions");
    assert(exceptionsFolder.outcome === "ok");

    const checked = await runCheck({
      eslint: ESLINT_UNLOADABLE,
      settings: `{
  "version": 2,
  "ruleSets": {},
  "checks": {
    "shorthand-name#identifier-names": "walker",
    "name-off-its-casing#filename-case": "not-adopted"
  }
}`,
      paths: {
        settingsFile: settingsFile.value,
        greeting: greeting.value,
        recordsFolder: recordsFolder.value,
        versionOneSettingsFile: versionOneSettingsFile.value,
        exceptionsFile: exceptionsFile.value,
        exceptionsFolder: exceptionsFolder.value,
      },
    });

    assert(checked.outcome === "ok");
    expect(checked.value.report).toEqual({
      ...WHOLE_WALKER_ONLY_REPORT,
      "not-adopted": [FILENAME_CASE],
      "not-run": [],
      available: [NAMING_CONVENTION],
    });
  });
});
