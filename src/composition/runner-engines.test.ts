import { assert, describe, expect, it, vi } from "vitest";

import type { RunnerModuleOf } from "../application/ports/engine/runner-location.ts";
import type { FileRemovalPort } from "../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../application/ports/host/module-loader-port.ts";
import { createAbsoluteRoot } from "../domain/repository/absolute-path.ts";
import { createRepoPath } from "../domain/repository/repo-path.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import { createRunnerEngines } from "./runner-engines.ts";

const UNLOADABLE = {
  outcome: "failed",
  error: { kind: "module-unloadable", path: "/install/runner.ts", detail: "missing" },
} as const;

describe("createRunnerEngines", () => {
  it("loads the named runner through the runner module it is given", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue(UNLOADABLE);
    const location = {
      installRoot: installRoot.value,
      moduleExtension: ".ts",
      modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      mechanism: "eslint",
    } as const;

    const loaded = await createRunnerEngines({ runnerModuleOf }).namedEngine.load({
      ...location,
      projectionKind: "mjs",
    });

    expect(loaded).toEqual({
      outcome: "failed",
      error: { kind: "engine-invalid", engine: "eslint", fault: UNLOADABLE.error },
    });
    expect(runnerModuleOf).toHaveBeenCalledExactlyOnceWith(location);
  });

  it("reads the version 1 projection through the runner module it is given", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const tracked = createRepoPath("src/a.ts");
    assert(tracked.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue(UNLOADABLE);
    const modules = { load: vi.fn<ModuleLoaderPort["load"]>() };
    const path = createPathPort({ flavour: "posix", workingDirectory: () => "/work" });

    const projection = createRunnerEngines({ runnerModuleOf }).versionOneProjectionOf({
      installRoot: installRoot.value,
      modules,
      path,
      moduleExtension: ".ts",
      projectionFile: projectionFile.value,
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: vi.fn<FileTextPort["exists"]>(),
        write: vi.fn<FileTextPort["write"]>(),
      },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
    });

    const inspected = await projection.inspect({
      installRoot: installRoot.value,
      repoRoot: repoRoot.value,
      trackedPaths: [tracked.value],
      declaredConfigRoots: [],
      clauses: [],
      records: [],
    });

    expect(inspected).toEqual({
      outcome: "failed",
      error: [{ kind: "runner-invalid-output", detail: UNLOADABLE.error }],
    });
    expect(runnerModuleOf).toHaveBeenCalledExactlyOnceWith({
      installRoot: installRoot.value,
      moduleExtension: ".ts",
      modules,
      path,
      mechanism: "eslint",
    });
  });

  it("hands the loaded projection steps the planning request of the version 1 projection", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const tracked = createRepoPath("src/a.ts");
    assert(tracked.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const readPlannedFiles = vi
      .fn()
      .mockResolvedValue({ outcome: "ok", value: ["disciplines.eslint.mjs"] });
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: {
        projectionSteps: vi
          .fn()
          .mockReturnValue({ readPlannedFiles, write: vi.fn(), readNamespacePlugins: vi.fn() }),
      },
    });
    const projection = createRunnerEngines({ runnerModuleOf }).versionOneProjectionOf({
      installRoot: installRoot.value,
      modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      moduleExtension: ".ts",
      projectionFile: projectionFile.value,
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: vi.fn<FileTextPort["exists"]>(),
        write: vi.fn<FileTextPort["write"]>(),
      },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
    });

    const inspected = await projection.inspect({
      installRoot: installRoot.value,
      repoRoot: repoRoot.value,
      trackedPaths: [tracked.value],
      declaredConfigRoots: [],
      clauses: [],
      records: [],
    });

    expect(inspected).toEqual({
      outcome: "ok",
      value: { files: ["disciplines.eslint.mjs"], clauseRuleIds: [] },
    });
    expect(readPlannedFiles).toHaveBeenCalledExactlyOnceWith({
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      declaredConfigRoots: [],
      trackedPaths: ["src/a.ts"],
      settingsFile: "disciplines.json",
      projectionFile: projectionFile.value,
      rules: [],
    });
  });
});
