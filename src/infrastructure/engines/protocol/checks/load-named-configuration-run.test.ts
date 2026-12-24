import { assert, describe, expect, it, vi } from "vitest";

import type { NamedEngineRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import type { RunnerModuleOf } from "../../../../application/ports/engine/runner-location.ts";
import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { createPathPort } from "../../../node/path-port.ts";
import type { ProjectedRunNames } from "./checks-runner-types.ts";
import { createNamedConfigurationRunLoader } from "./load-named-configuration-run.ts";

const INSTALL_ROOT = "/install";

const REPO_ROOT = "/repo";

const LOCATION = {
  mechanism: "eslint",
  moduleExtension: ".ts",
  modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
} as const;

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
  bindings: [],
} satisfies Omit<NamedEngineRunRequest, "files" | "trackedPaths" | "repoRoot" | "installRoot">;

const NAMES = {
  settingsFile: "disciplines.json",
  ruleIds: new Map(),
  packageFiles: [],
} satisfies Omit<ProjectedRunNames, "configuration">;

const CURRENT_REPORT = {
  hits: [],
  nativeExceptions: [],
  measured: [],
  inapplicable: [],
  projection: "current",
  projectionFile: "disciplines.eslint.mjs",
  slices: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
};

describe("createNamedConfigurationRunLoader", () => {
  it("loads the ESLint runner module from its location and runs it under the named configuration files", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const configuration = createRepoPath("disciplines.eslint.mjs");
    assert(configuration.outcome === "ok");
    const run = {
      ...RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      files: [file.value],
      trackedPaths: [file.value],
    };
    const names = { ...NAMES, configuration: configuration.value };
    const namedConfigurationRun = vi.fn().mockResolvedValue({
      outcome: "ok",
      value: { report: CURRENT_REPORT, unappliedSlices: ["packages/b"] },
    });
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: {
        namedChecksRunner: { fileScope: "typescript", projectedKinds: ["inline-disable"] },
        namedConfigurationRun,
      },
    });
    const load = createNamedConfigurationRunLoader({
      runnerModuleOf,
      location: { ...LOCATION, installRoot: installRoot.value },
    });

    const loaded = await load();
    assert(loaded.outcome === "ok");

    await loaded.value({ run, names });

    expect({
      loadedAt: runnerModuleOf.mock.calls,
      ranWith: namedConfigurationRun.mock.calls,
    }).toStrictEqual({
      loadedAt: [[{ ...LOCATION, installRoot: installRoot.value }]],
      ranWith: [[{ run, names }]],
    });
  });

  it("reports the run under named configuration files as ESLint's engine run", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const configuration = createRepoPath("disciplines.eslint.mjs");
    assert(configuration.outcome === "ok");
    const run = {
      ...RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      files: [file.value],
      trackedPaths: [file.value],
    };
    const names = { ...NAMES, configuration: configuration.value };
    const namedConfigurationRun = vi.fn().mockResolvedValue({
      outcome: "ok",
      value: {
        report: CURRENT_REPORT,
        unappliedSlices: ["packages/b"],
      },
    });
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: {
        namedChecksRunner: { fileScope: "typescript", projectedKinds: ["inline-disable"] },
        namedConfigurationRun,
      },
    });
    const load = createNamedConfigurationRunLoader({
      runnerModuleOf,
      location: { ...LOCATION, installRoot: installRoot.value },
    });

    const loaded = await load();
    assert(loaded.outcome === "ok");

    const measured = await loaded.value({ run, names });

    expect(measured).toStrictEqual({
      outcome: "ok",
      value: {
        report: {
          hits: [],
          nativeExceptions: [],
          measured: [],
          projection: "current-with-file",
          projectionFile: "disciplines.eslint.mjs",
          slices: [],
          unprojectedFolders: [],
          misnamedRuleIds: [],
          mechanism: "eslint",
          coverableKinds: ["inline-disable"],
          coverage: { kind: "scoped", candidateFiles: ["src/a.ts"], inapplicable: [] },
          comparedOutputs: [],
        },
        unappliedSlices: ["packages/b"],
      },
    });
  });

  it("gives the runner's failure as the failure of the located mechanism", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const configuration = createRepoPath("disciplines.eslint.mjs");
    assert(configuration.outcome === "ok");
    const run = {
      ...RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      files: [file.value],
      trackedPaths: [file.value],
    };
    const names = { ...NAMES, configuration: configuration.value };
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: {
        namedChecksRunner: { fileScope: "typescript", projectedKinds: [] },
        namedConfigurationRun: vi.fn().mockResolvedValue({
          outcome: "failed",
          error: [{ kind: "team-config-unloadable", detail: "broken" }],
        }),
      },
    });
    const load = createNamedConfigurationRunLoader({
      runnerModuleOf,
      location: { ...LOCATION, installRoot: installRoot.value, mechanism: "oxlint" },
    });

    const loaded = await load();
    assert(loaded.outcome === "ok");

    const measured = await loaded.value({ run, names });

    expect(measured).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "oxlint",
        failures: [{ kind: "team-config-unloadable", detail: "broken" }],
      },
    });
  });

  it("refuses a run result that is not a measurement as invalid runner output", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const configuration = createRepoPath("disciplines.eslint.mjs");
    assert(configuration.outcome === "ok");
    const run = {
      ...RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      files: [file.value],
      trackedPaths: [file.value],
    };
    const names = { ...NAMES, configuration: configuration.value };
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: {
        namedChecksRunner: { fileScope: "typescript", projectedKinds: [] },
        namedConfigurationRun: vi.fn().mockResolvedValue({ outcome: "ok", value: {} }),
      },
    });
    const load = createNamedConfigurationRunLoader({
      runnerModuleOf,
      location: { ...LOCATION, installRoot: installRoot.value },
    });

    const loaded = await load();
    assert(loaded.outcome === "ok");

    const measured = await loaded.value({ run, names });

    expect(measured).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "eslint",
        failures: [
          {
            kind: "runner-invalid-output",
            detail:
              "✖ Invalid input: expected object, received undefined\n  → at value.report\n✖ Invalid input: expected array, received undefined\n  → at value.unappliedSlices",
          },
        ],
      },
    });
  });

  it("refuses a runner module that offers no named configuration run as an invalid ESLint runner", async () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: { namedChecksRunner: { fileScope: "typescript", projectedKinds: [] } },
    });
    const load = createNamedConfigurationRunLoader({
      runnerModuleOf,
      location: { ...LOCATION, installRoot: installRoot.value },
    });

    const loaded = await load();

    expect(loaded).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-invalid",
        mechanism: "eslint",
        detail:
          "✖ Invalid input: expected function, received undefined\n  → at namedConfigurationRun",
      },
    });
  });

  it("gives a rejected run as ESLint's runner failure", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const configuration = createRepoPath("disciplines.eslint.mjs");
    assert(configuration.outcome === "ok");
    const run = {
      ...RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      files: [file.value],
      trackedPaths: [file.value],
    };
    const names = { ...NAMES, configuration: configuration.value };
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: {
        namedChecksRunner: { fileScope: "typescript", projectedKinds: [] },
        namedConfigurationRun: vi.fn().mockRejectedValue(new Error("gone")),
      },
    });
    const load = createNamedConfigurationRunLoader({
      runnerModuleOf,
      location: { ...LOCATION, installRoot: installRoot.value },
    });

    const loaded = await load();
    assert(loaded.outcome === "ok");

    const measured = await loaded.value({ run, names });

    expect(measured).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "eslint",
        failures: [
          {
            kind: "runner-invalid-output",
            detail: "the runner call threw or rejected: gone",
          },
        ],
      },
    });
  });

  it("gives a runner module that cannot be loaded as an invalid runner of the located mechanism", async () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "module-unloadable",
        path: "/install/src/infrastructure/engines/eslint/runner/runner.ts",
        detail: "no such file",
      },
    });
    const load = createNamedConfigurationRunLoader({
      runnerModuleOf,
      location: { ...LOCATION, installRoot: installRoot.value, mechanism: "oxlint" },
    });

    const loaded = await load();

    expect(loaded).toStrictEqual({
      outcome: "failed",
      error: { kind: "runner-invalid", mechanism: "oxlint", detail: "no such file" },
    });
  });
});
