import { describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../application/ports/file-system/directory-port.ts";
import type { DirectoryRemovalPort } from "../application/ports/file-system/directory-removal-port.ts";
import type { EntryKindPort } from "../application/ports/file-system/entry-kind-port.ts";
import type { FileCreationPort } from "../application/ports/file-system/file-creation-port.ts";
import type { FileRemovalPort } from "../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { GitPort, GitTreePort } from "../application/ports/git-port.ts";
import type { ModuleLoaderPort } from "../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../application/ports/host/path-port.ts";
import type { EngineStageRequest } from "../application/run/version-two-run.ts";
import { absoluteRootOf } from "../domain/repository/absolute-root-of.ts";
import { DEFAULT_CONVENTIONS } from "../domain/settings/conventions.ts";
import type { ExecutionPort } from "../infrastructure/node/process/execution-port.ts";
import { installedPortsOver, type NodePorts } from "./installed-ports.ts";

const nodePorts = (): NodePorts => ({
  path: {
    join: vi.fn<PathPort["join"]>(),
    joinRepository: vi.fn<PathPort["joinRepository"]>(),
    relative: vi.fn<PathPort["relative"]>(),
    directoryOf: vi.fn<PathPort["directoryOf"]>(),
    repositoryDirectoryOf: vi.fn<PathPort["repositoryDirectoryOf"]>(),
    resolve: vi.fn<PathPort["resolve"]>(),
    fromFileUrl: vi.fn<PathPort["fromFileUrl"]>(),
  },
  fileText: {
    read: vi.fn<FileTextPort["read"]>(),
    exists: vi.fn<FileTextPort["exists"]>(),
    write: vi.fn<FileTextPort["write"]>(),
  },
  modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
  git: {
    trackedPaths: vi.fn<GitPort["trackedPaths"]>(),
    changedSince: vi.fn<GitPort["changedSince"]>(),
    contentInBase: vi.fn<GitPort["contentInBase"]>(),
    textInBase: vi.fn<GitPort["textInBase"]>(),
    renamedSince: vi.fn<GitPort["renamedSince"]>(),
  },
  gitTree: {
    pathsAt: vi.fn<GitTreePort["pathsAt"]>().mockReturnValue({ outcome: "ok", value: [] }),
  },
  directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
  fileCreation: { createNew: vi.fn<FileCreationPort["createNew"]>() },
  fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
  directoryRemoval: { removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>() },
  entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
  measurementExecution: { run: vi.fn<ExecutionPort<"passed-through", "opened">["run"]>() },
});

describe("installedPortsOver", () => {
  it("hands the node ports it is given on as the tool's own", () => {
    const node = nodePorts();
    const ports = installedPortsOver(node);
    expect([
      ports.path,
      ports.fileText,
      ports.modules,
      ports.git,
      ports.gitTree,
      ports.directory,
    ]).toEqual([node.path, node.fileText, node.modules, node.git, node.gitTree, node.directory]);
    expect([
      ports.fileCreation,
      ports.fileRemoval,
      ports.directoryRemoval,
      ports.entryKind,
    ]).toEqual([node.fileCreation, node.fileRemoval, node.directoryRemoval, node.entryKind]);
  });

  it("reads a repository's exceptions at a base revision through the node git tree it was given", () => {
    const node = nodePorts();
    const repoRoot = absoluteRootOf("/repo");
    const read = installedPortsOver(node)
      .exceptionRepositoryOf({ repoRoot })
      .readAt({ revision: "origin/main" });
    expect({ read, asked: vi.mocked(node.gitTree.pathsAt).mock.calls }).toEqual({
      read: { outcome: "ok", value: [] },
      asked: [[{ repoRoot: "/repo", revision: "origin/main" }]],
    });
  });

  it("measures upgrade's engines from the installed measurement entry, over the node path it was given", async () => {
    const node = nodePorts();
    vi.mocked(node.path.join).mockReturnValue("/install/src/measure-engines.process.js");
    vi.mocked(node.measurementExecution.run).mockReturnValue({
      outcome: "failed",
      error: {
        kind: "launch-failed",
        detail: "launch refused",
        stdout: "",
        stderr: "",
        code: "ENOENT",
        signal: undefined,
      },
    });
    const ports = installedPortsOver(node);
    const stages = ports.childMeasuredStagesOver({
      ports,
      locations: {
        repoRoot: absoluteRootOf("/repo"),
        installRoot: absoluteRootOf("/install"),
        moduleExtension: ".js",
        baseRevision: "origin/main",
      },
    });
    const stage: EngineStageRequest = {
      settings: {
        selection: { selected: [] },
        eslintConfigLookup: { lookup: "detected" },
        conventions: DEFAULT_CONVENTIONS,
        eslintProjectionKind: "mjs",
      },
      records: { records: [] },
      tree: { tracked: [], declaredConfigRoots: [] },
      checks: [],
    };

    const measured = await stages.engines(stage);

    expect(measured).toEqual({
      outcome: "failed",
      error: {
        context: "shared",
        failure: {
          kind: "unexpected-error",
          detail: "the measurement process did not finish: launch refused",
        },
      },
    });
    expect(node.path.join).toHaveBeenCalledExactlyOnceWith({
      segments: ["/install", "src", "measure-engines.process.js"],
    });
    expect(node.measurementExecution.run).toHaveBeenCalledExactlyOnceWith({
      arguments: ["/install/src/measure-engines.process.js", "/install", "/repo", "origin/main"],
      input: '{"tracked":[],"declaredConfigRoots":[]}',
    });
  });
});
