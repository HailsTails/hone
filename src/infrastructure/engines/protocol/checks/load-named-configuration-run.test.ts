import { assert, describe, expect, it, vi } from "vitest";

import type { NamedEngineRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import type { RunnerModuleOf } from "../../../../application/ports/engine/runner-location.ts";
import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import { absoluteRootOf } from "../../../../domain/repository/absolute-root-of.ts";
import { repoPathOf } from "../../../../domain/repository/repo-path-of.ts";
import { createPathPort } from "../../../node/path-port.ts";
import type { ProjectedRunNames } from "./checks-runner-types.ts";
import { createNamedConfigurationRunLoader } from "./load-named-configuration-run.ts";

const LOCATION = {
  installRoot: absoluteRootOf("/install"),
  moduleExtension: ".ts",
  modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
} as const;

const RUN: NamedEngineRunRequest = {
  repoRoot: absoluteRootOf("/repo"),
  installRoot: absoluteRootOf("/install"),
  files: [repoPathOf("src/a.ts")],
  trackedPaths: [repoPathOf("src/a.ts")],
  answered: [],
  declaredConfigRoots: [],
  declaredConfigLookup: undefined,
  testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
  bindings: [],
};

const NAMES: ProjectedRunNames = {
  settingsFile: "disciplines.json",
  configuration: repoPathOf("disciplines.eslint.mjs"),
  ruleIds: new Map(),
  packageFiles: [],
};

describe("createNamedConfigurationRunLoader", () => {
  it("loads the ESLint runner module and reports its run under named configuration files as ESLint's engine run", async () => {
    const namedConfigurationRun = vi.fn().mockResolvedValue({
      outcome: "ok",
      value: {
        report: {
          hits: [],
          nativeExceptions: [],
          measured: [],
          inapplicable: [],
          projection: "current",
          projectionFile: "disciplines.eslint.mjs",
          slices: [],
          nestedConfigurations: [],
          unprojectedFolders: [],
          misnamedRuleIds: [],
        },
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
    const load = createNamedConfigurationRunLoader({ runnerModuleOf, location: LOCATION });

    const loaded = await load();
    assert(loaded.outcome === "ok");
    const measured = await loaded.value({ run: RUN, names: NAMES });

    expect({
      measured,
      loadedAt: runnerModuleOf.mock.calls,
      ranWith: namedConfigurationRun.mock.calls,
    }).toStrictEqual({
      measured: {
        outcome: "ok",
        value: {
          report: {
            hits: [],
            nativeExceptions: [],
            measured: [],
            projection: "current-with-file",
            projectionFile: "disciplines.eslint.mjs",
            slices: [],
            nestedConfigurations: [],
            unprojectedFolders: [],
            misnamedRuleIds: [],
            mechanism: "eslint",
            coverableKinds: ["inline-disable"],
            coverage: { kind: "scoped", candidateFiles: ["src/a.ts"], inapplicable: [] },
            comparedOutputs: [],
          },
          unappliedSlices: ["packages/b"],
        },
      },
      loadedAt: [[{ ...LOCATION, mechanism: "eslint" }]],
      ranWith: [[{ run: RUN, names: NAMES }]],
    });
  });

  it("gives the runner's failure as ESLint's runner failure", async () => {
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: {
        namedChecksRunner: { fileScope: "typescript", projectedKinds: [] },
        namedConfigurationRun: vi.fn().mockResolvedValue({
          outcome: "failed",
          error: { kind: "team-config-unloadable", detail: "broken" },
        }),
      },
    });
    const load = createNamedConfigurationRunLoader({ runnerModuleOf, location: LOCATION });

    const loaded = await load();
    assert(loaded.outcome === "ok");
    const measured = await loaded.value({ run: RUN, names: NAMES });

    expect(measured).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "eslint",
        failure: { kind: "team-config-unloadable", detail: "broken" },
      },
    });
  });

  it("refuses a run result that is not a measurement as invalid runner output", async () => {
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: {
        namedChecksRunner: { fileScope: "typescript", projectedKinds: [] },
        namedConfigurationRun: vi.fn().mockResolvedValue({ outcome: "ok", value: {} }),
      },
    });
    const load = createNamedConfigurationRunLoader({ runnerModuleOf, location: LOCATION });

    const loaded = await load();
    assert(loaded.outcome === "ok");
    const measured = await loaded.value({ run: RUN, names: NAMES });

    expect(measured).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "eslint",
        failure: {
          kind: "runner-invalid-output",
          detail:
            "✖ Invalid input: expected object, received undefined\n  → at value.report\n✖ Invalid input: expected array, received undefined\n  → at value.unappliedSlices",
        },
      },
    });
  });

  it("refuses a runner module that offers no named configuration run as an invalid ESLint runner", async () => {
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: { namedChecksRunner: { fileScope: "typescript", projectedKinds: [] } },
    });
    const load = createNamedConfigurationRunLoader({ runnerModuleOf, location: LOCATION });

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
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: {
        namedChecksRunner: { fileScope: "typescript", projectedKinds: [] },
        namedConfigurationRun: vi.fn().mockRejectedValue(new Error("gone")),
      },
    });
    const load = createNamedConfigurationRunLoader({ runnerModuleOf, location: LOCATION });

    const loaded = await load();
    assert(loaded.outcome === "ok");
    const measured = await loaded.value({ run: RUN, names: NAMES });

    expect(measured).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "eslint",
        failure: {
          kind: "runner-invalid-output",
          detail: "the runner call threw or rejected: gone",
        },
      },
    });
  });

  it("gives a runner module that cannot be loaded as an invalid ESLint runner", async () => {
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "module-unloadable",
        path: "/install/src/infrastructure/engines/eslint/runner/runner.ts",
        detail: "no such file",
      },
    });
    const load = createNamedConfigurationRunLoader({ runnerModuleOf, location: LOCATION });

    const loaded = await load();

    expect(loaded).toStrictEqual({
      outcome: "failed",
      error: { kind: "runner-invalid", mechanism: "eslint", detail: "no such file" },
    });
  });
});
