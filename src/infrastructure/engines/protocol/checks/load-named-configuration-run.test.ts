import { assert, describe, expect, it, vi } from "vitest";

import type { NamedEngineRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import type { RunnerModuleOf } from "../../../../application/ports/engine/runner-location.ts";
import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { areAbsolutePaths } from "../../../../domain/repository/absolute-paths.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../../domain/repository/repo-paths.ts";
import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
import type { LintCheckBinding } from "../../../../domain/runner/check-binding.ts";
import { createPathPort } from "../../../node/path-port.ts";
import type { ProjectedRunNames } from "./checks-runner-types.ts";
import { createNamedConfigurationRunLoader } from "./load-named-configuration-run.ts";

const INSTALL_ROOT = "/install";

const REPO_ROOT = "/repo";

const LOCATION = {
  engine: "eslint",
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
  judged: [],
} satisfies Omit<NamedEngineRunRequest, "trackedPaths" | "repoRoot" | "installRoot">;

const ESLINT_BINDING = {
  address: "leftover-debugging#debug-statement",
  ruleSet: "hone",
  engine: "eslint",
  anchor: { kind: "file" },
  pieceRoot: "/install/pieces/debug-statement",
  settings: {},
  settingValues: {},
  checkOptions: { kind: "piece" },
} satisfies Omit<LintCheckBinding, "edition">;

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
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding = { ...ESLINT_BINDING, edition: firstEdition.value };
    const run = {
      ...RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      trackedPaths: [file.value],
      judged: [{ binding, files: [file.value] }],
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
    const roots = { repoRoot: REPO_ROOT, installRoot: INSTALL_ROOT };
    assert(areAbsolutePaths(roots));
    const paths = { file: "src/a.ts", configuration: "disciplines.eslint.mjs" };
    assert(areRepoPaths(paths));
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding = { ...ESLINT_BINDING, edition: firstEdition.value };
    const run = {
      ...RUN,
      ...roots,
      trackedPaths: [paths.file],
      judged: [{ binding, files: [paths.file] }],
    };
    const names = { ...NAMES, configuration: paths.configuration };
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
      location: { ...LOCATION, installRoot: roots.installRoot },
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
          engine: "eslint",
          coverableKinds: ["inline-disable"],
          coverage: { kind: "scoped", candidateFiles: ["src/a.ts"], inapplicable: [] },
          comparedOutputs: [],
        },
        unappliedSlices: ["packages/b"],
      },
    });
  });

  it("gives the runner's failure as the failure of the located engine", async () => {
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
      trackedPaths: [file.value],
    };
    const names = { ...NAMES, configuration: configuration.value };
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: {
        namedChecksRunner: { fileScope: "typescript", projectedKinds: [] },
        namedConfigurationRun: vi.fn().mockResolvedValue({
          outcome: "failed",
          error: [
            {
              kind: "team-config-unloadable",
              detail: { kind: "parser-text", parser: "eslint", text: "broken" },
            },
          ],
        }),
      },
    });
    const load = createNamedConfigurationRunLoader({
      runnerModuleOf,
      location: { ...LOCATION, installRoot: installRoot.value, engine: "oxlint" },
    });

    const loaded = await load();
    assert(loaded.outcome === "ok");

    const measured = await loaded.value({ run, names });

    expect(measured).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "engine-failed",
        engine: "oxlint",
        failures: [
          {
            kind: "team-config-unloadable",
            detail: { kind: "parser-text", parser: "eslint", text: "broken" },
          },
        ],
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
        kind: "engine-failed",
        engine: "eslint",
        failures: [
          {
            kind: "runner-invalid-output",
            detail: {
              kind: "output-refused",
              fields: [
                { kind: "field-refused", path: ["value", "report"], refusal: { kind: "missing" } },
                {
                  kind: "field-refused",
                  path: ["value", "unappliedSlices"],
                  refusal: { kind: "missing" },
                },
              ],
            },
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
        kind: "engine-invalid",
        engine: "eslint",
        fault: {
          kind: "module-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["namedConfigurationRun"],
              refusal: { kind: "missing" },
            },
          ],
        },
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
        kind: "engine-failed",
        engine: "eslint",
        failures: [
          {
            kind: "runner-invalid-output",
            detail: { kind: "call-threw", detail: "gone" },
          },
        ],
      },
    });
  });

  it("gives a runner module that cannot be loaded as an invalid runner of the located engine", async () => {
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
      location: { ...LOCATION, installRoot: installRoot.value, engine: "oxlint" },
    });

    const loaded = await load();

    expect(loaded).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "engine-invalid",
        engine: "oxlint",
        fault: {
          kind: "module-unloadable",
          path: "/install/src/infrastructure/engines/eslint/runner/runner.ts",
          detail: "no such file",
        },
      },
    });
  });
});
