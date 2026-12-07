import { assert, describe, expect, it, vi } from "vitest";

import type { RunnerModuleOf } from "../../../../application/ports/engine/runner-location.ts";
import type { ProjectionRequest } from "../../../../application/ports/engine/runner-module.ts";
import type { FileRemovalPort } from "../../../../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import type { VersionOneProjectionFile } from "../../../../application/ports/upgrade/version-one-projection-port.ts";
import { absoluteRootOf } from "../../../../domain/repository/absolute-root-of.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { createPathPort } from "../../../node/path-port.ts";
import { versionOneProjectionPortOver } from "./load-version-one-projection.ts";

const INSTALL_ROOT = absoluteRootOf("/install");
const REPOSITORY = absoluteRootOf("/repo");
const PROJECTION = "disciplines.eslint.mjs";
const REQUEST: ProjectionRequest = {
  repoRoot: REPOSITORY,
  installRoot: INSTALL_ROOT,
  clauses: [],
  records: [],
  declaredConfigRoots: [],
  trackedPaths: [],
};

const PROJECTION_FILE = {
  projection: REQUEST,
  text: 'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-2/cd2/cd2.eslint-plugin.js";\n',
} satisfies Omit<VersionOneProjectionFile, "file">;

describe("versionOneProjectionPortOver", () => {
  it("does not load the ESLint runner module before an operation runs", () => {
    const runnerModuleOf = vi.fn<RunnerModuleOf>();
    const projectionOf = versionOneProjectionPortOver({ runnerModuleOf });

    projectionOf({
      installRoot: INSTALL_ROOT,
      moduleExtension: ".js",
      modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        write: vi.fn<FileTextPort["write"]>(),
        exists: vi.fn<FileTextPort["exists"]>(),
      },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
    });

    expect(runnerModuleOf).not.toHaveBeenCalled();
  });

  it("loads the ESLint runner module once and creates one projection adapter over the platform for every operation", async () => {
    const projectionPath = createRepoPath(PROJECTION);
    assert(projectionPath.outcome === "ok");
    const projectionFile = { ...PROJECTION_FILE, file: projectionPath.value };
    const operation = vi.fn().mockResolvedValue({ outcome: "ok", value: "" });
    const factory = vi.fn().mockReturnValue({
      inspect: operation,
      prepare: operation,
      mapImportsToVersionTwo: operation,
    });
    const runnerModuleOf = vi
      .fn<RunnerModuleOf>()
      .mockResolvedValue({ outcome: "ok", value: { versionOneProjectionOver: factory } });
    const modules = { load: vi.fn<ModuleLoaderPort["load"]>() };
    const path = createPathPort({ flavour: "posix", workingDirectory: () => "/work" });
    const fileText = {
      read: vi.fn<FileTextPort["read"]>(),
      write: vi.fn<FileTextPort["write"]>(),
      exists: vi.fn<FileTextPort["exists"]>(),
    };
    const fileRemoval = { remove: vi.fn<FileRemovalPort["remove"]>() };
    const projectionOf = versionOneProjectionPortOver({ runnerModuleOf });
    const adapter = projectionOf({
      installRoot: INSTALL_ROOT,
      moduleExtension: ".js",
      modules,
      path,
      fileText,
      fileRemoval,
    });

    await adapter.inspect(REQUEST);
    await adapter.prepare(REQUEST);

    await adapter.mapImportsToVersionTwo(projectionFile);

    expect(runnerModuleOf).toHaveBeenCalledExactlyOnceWith({
      installRoot: INSTALL_ROOT,
      moduleExtension: ".js",
      modules,
      path,
      mechanism: "eslint",
    });
    expect(factory).toHaveBeenCalledExactlyOnceWith({
      fileText,
      fileRemoval,
      moduleExtension: ".js",
      path,
    });
  });

  it("hands each operation to the projection adapter and returns what it gives back", async () => {
    const projectionPath = createRepoPath(PROJECTION);
    assert(projectionPath.outcome === "ok");
    const projectionFile = { ...PROJECTION_FILE, file: projectionPath.value };
    const inspect = vi.fn().mockResolvedValue({
      outcome: "ok",
      value: { files: [PROJECTION], ruleIds: new Map() },
    });
    const prepare = vi
      .fn()
      .mockResolvedValue({ outcome: "ok", value: [{ path: PROJECTION, effect: "unchanged" }] });
    const mapImportsToVersionTwo = vi.fn().mockResolvedValue({
      outcome: "ok",
      value: 'import piece0 from "@hailstails/hone/reused-rules/eslint";\n',
    });
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: {
        versionOneProjectionOver: vi
          .fn()
          .mockReturnValue({ inspect, prepare, mapImportsToVersionTwo }),
      },
    });
    const projectionOf = versionOneProjectionPortOver({ runnerModuleOf });
    const adapter = projectionOf({
      installRoot: INSTALL_ROOT,
      moduleExtension: ".js",
      modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        write: vi.fn<FileTextPort["write"]>(),
        exists: vi.fn<FileTextPort["exists"]>(),
      },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
    });

    const inspected = await adapter.inspect(REQUEST);
    const prepared = await adapter.prepare(REQUEST);

    const mapped = await adapter.mapImportsToVersionTwo(projectionFile);

    expect({ inspected, prepared, mapped }).toEqual({
      inspected: { outcome: "ok", value: { files: [PROJECTION], ruleIds: new Map() } },
      prepared: { outcome: "ok", value: [{ path: PROJECTION, effect: "unchanged" }] },
      mapped: {
        outcome: "ok",
        value: 'import piece0 from "@hailstails/hone/reused-rules/eslint";\n',
      },
    });
    expect(inspect).toHaveBeenCalledExactlyOnceWith(REQUEST);
    expect(prepare).toHaveBeenCalledExactlyOnceWith(REQUEST);
    expect(mapImportsToVersionTwo).toHaveBeenCalledExactlyOnceWith(projectionFile);
  });

  it("rejects an invalid projection inspection at the engine boundary", async () => {
    const inspect = vi.fn().mockResolvedValue({ outcome: "ok", value: { files: [], ruleIds: [] } });
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: {
        versionOneProjectionOver: vi
          .fn()
          .mockReturnValue({ inspect, prepare: vi.fn(), mapImportsToVersionTwo: vi.fn() }),
      },
    });
    const projectionOf = versionOneProjectionPortOver({ runnerModuleOf });
    const adapter = projectionOf({
      installRoot: INSTALL_ROOT,
      moduleExtension: ".js",
      modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        write: vi.fn<FileTextPort["write"]>(),
        exists: vi.fn<FileTextPort["exists"]>(),
      },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
    });
    const inspection = adapter.inspect(REQUEST);

    await expect(inspection).resolves.toEqual({
      outcome: "failed",
      error: { kind: "runner-invalid-output", detail: expect.stringContaining("ruleIds") },
    });
  });

  it("rejects mapped projection text that is not text at the engine boundary", async () => {
    const projectionPath = createRepoPath(PROJECTION);
    assert(projectionPath.outcome === "ok");
    const projectionFile = { ...PROJECTION_FILE, file: projectionPath.value };
    const mapImportsToVersionTwo = vi.fn().mockResolvedValue({ outcome: "ok", value: 7 });
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: {
        versionOneProjectionOver: vi
          .fn()
          .mockReturnValue({ inspect: vi.fn(), prepare: vi.fn(), mapImportsToVersionTwo }),
      },
    });
    const projectionOf = versionOneProjectionPortOver({ runnerModuleOf });
    const adapter = projectionOf({
      installRoot: INSTALL_ROOT,
      moduleExtension: ".js",
      modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        write: vi.fn<FileTextPort["write"]>(),
        exists: vi.fn<FileTextPort["exists"]>(),
      },
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
    });

    const mapped = await adapter.mapImportsToVersionTwo(projectionFile);

    expect(mapped).toEqual({
      outcome: "failed",
      error: { kind: "runner-invalid-output", detail: expect.stringContaining("string") },
    });
  });
});
