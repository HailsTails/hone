import { assert, describe, expect, it, vi } from "vitest";

import type { RunnerModuleOf } from "../../../../application/ports/engine/runner-location.ts";
import type { ProjectionRequest } from "../../../../application/ports/engine/runner-module.ts";
import type { FileRemovalPort } from "../../../../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import type { VersionOneProjectionFile } from "../../../../application/ports/upgrade/version-one-projection-port.ts";
import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../domain/settings/every-ok.ts";
import { createPathPort } from "../../../node/path-port.ts";
import { versionOneProjectionPortOver } from "./load-version-one-projection.ts";

const INSTALL_ROOT = "/install";
const REPOSITORY = "/repo";

const ROOTS = [INSTALL_ROOT, REPOSITORY] as const;
const PROJECTION = "disciplines.eslint.mjs";
const REQUEST = {
  clauses: [],
  records: [],
  declaredConfigRoots: [],
  trackedPaths: [],
} satisfies Omit<ProjectionRequest, "repoRoot" | "installRoot">;

const PROJECTION_FILE = {
  text: 'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-2/cd2/cd2.eslint-plugin.js";\n',
} satisfies Omit<VersionOneProjectionFile, "file" | "projection">;

describe("versionOneProjectionPortOver", () => {
  it("does not load the ESLint runner module before an operation runs", () => {
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const runnerModuleOf = vi.fn<RunnerModuleOf>();
    const projectionOf = versionOneProjectionPortOver({ runnerModuleOf });

    projectionOf({
      installRoot: installRoot.value,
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
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [installRoot, repoRoot] = roots.value;
    const projectionPath = createRepoPath(PROJECTION);
    assert(projectionPath.outcome === "ok");
    const projectionFile = {
      ...PROJECTION_FILE,
      projection: { ...REQUEST, repoRoot, installRoot },
      file: projectionPath.value,
    };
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
      installRoot,
      moduleExtension: ".js",
      modules,
      path,
      fileText,
      fileRemoval,
    });

    await adapter.inspect({ ...REQUEST, repoRoot, installRoot });
    await adapter.prepare({ ...REQUEST, repoRoot, installRoot });

    await adapter.mapImportsToVersionTwo(projectionFile);

    expect(runnerModuleOf).toHaveBeenCalledExactlyOnceWith({
      installRoot,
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
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [installRoot, repoRoot] = roots.value;
    const projectionPath = createRepoPath(PROJECTION);
    assert(projectionPath.outcome === "ok");
    const projectionFile = {
      ...PROJECTION_FILE,
      projection: { ...REQUEST, repoRoot, installRoot },
      file: projectionPath.value,
    };
    const inspect = vi.fn().mockResolvedValue({
      outcome: "ok",
      value: { files: [PROJECTION], clauseRuleIds: [] },
    });
    const prepare = vi
      .fn()
      .mockResolvedValue({ outcome: "ok", value: [{ path: PROJECTION, effect: "unchanged" }] });
    const versionTwoImports = { text: "export default [];\n", droppedNamespaces: ["hone-cd2"] };
    const mapImportsToVersionTwo = vi
      .fn()
      .mockResolvedValue({ outcome: "ok", value: versionTwoImports });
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
      installRoot,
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

    const inspected = await adapter.inspect({ ...REQUEST, repoRoot, installRoot });
    const prepared = await adapter.prepare({ ...REQUEST, repoRoot, installRoot });

    const mapped = await adapter.mapImportsToVersionTwo(projectionFile);

    expect({ inspected, prepared, mapped }).toEqual({
      inspected: { outcome: "ok", value: { files: [PROJECTION], clauseRuleIds: [] } },
      prepared: { outcome: "ok", value: [{ path: PROJECTION, effect: "unchanged" }] },
      mapped: { outcome: "ok", value: versionTwoImports },
    });
    expect(inspect).toHaveBeenCalledExactlyOnceWith({ ...REQUEST, repoRoot, installRoot });
    expect(prepare).toHaveBeenCalledExactlyOnceWith({ ...REQUEST, repoRoot, installRoot });
    expect(mapImportsToVersionTwo).toHaveBeenCalledExactlyOnceWith(projectionFile);
  });

  it("gives an unavailable ESLint as the operation's failure, as the runner loader names it", async () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [installRoot, repoRoot] = roots.value;
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "eslint",
        failures: [
          {
            kind: "toolchain-unavailable",
            peers: [
              {
                packageName: "eslint",
                peer: "optional",
                supported: "^10.15.0",
                found: { state: "not-installed" },
              },
            ],
          },
        ],
      },
    });
    const projectionOf = versionOneProjectionPortOver({ runnerModuleOf });
    const adapter = projectionOf({
      installRoot,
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

    const inspection = adapter.inspect({ ...REQUEST, repoRoot, installRoot });

    await expect(inspection).resolves.toEqual({
      outcome: "failed",
      error: [
        {
          kind: "toolchain-unavailable",
          peers: [
            {
              packageName: "eslint",
              peer: "optional",
              supported: "^10.15.0",
              found: { state: "not-installed" },
            },
          ],
        },
      ],
    });
  });

  it("rejects an invalid projection inspection at the engine boundary", async () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [installRoot, repoRoot] = roots.value;
    const inspect = vi.fn().mockResolvedValue({
      outcome: "ok",
      value: { files: [], clauseRuleIds: "CD-14#class-syntax" },
    });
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
      installRoot,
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

    const inspection = adapter.inspect({ ...REQUEST, repoRoot, installRoot });

    await expect(inspection).resolves.toEqual({
      outcome: "failed",
      error: [{ kind: "runner-invalid-output", detail: expect.stringContaining("clauseRuleIds") }],
    });
  });

  it("rejects mapped projection text that is not text at the engine boundary", async () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [installRoot, repoRoot] = roots.value;
    const projectionPath = createRepoPath(PROJECTION);
    assert(projectionPath.outcome === "ok");
    const projectionFile = {
      ...PROJECTION_FILE,
      projection: { ...REQUEST, repoRoot, installRoot },
      file: projectionPath.value,
    };
    const mapImportsToVersionTwo = vi
      .fn()
      .mockResolvedValue({ outcome: "ok", value: { text: 7, droppedNamespaces: [] } });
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
      installRoot,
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
      error: [{ kind: "runner-invalid-output", detail: expect.stringContaining("string") }],
    });
  });
});
