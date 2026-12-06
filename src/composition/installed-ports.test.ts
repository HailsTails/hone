import { assert, describe, expect, it, vi } from "vitest";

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
import type { SymptomCatalogue } from "../domain/language-layer/symptom-catalogue.ts";
import { absoluteRootOf } from "../domain/repository/absolute-root-of.ts";
import { createRepoPath } from "../domain/repository/repo-path.ts";
import { DEFAULT_CONVENTIONS } from "../domain/settings/conventions.ts";
import { everyOk } from "../domain/settings/every-ok.ts";
import type { ExecutionPort } from "../infrastructure/node/process/execution-port.ts";
import { createToolPorts, type NodePorts } from "./installed-ports.ts";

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

const TOOL_PATHS = [
  "hone-records",
  "disciplines.json",
  "discipline-exceptions.json",
  "discipline-exceptions",
] as const;

const MOVED_RECORDS_PATHS = [
  "config/records",
  "disciplines.json",
  "discipline-exceptions.json",
  "discipline-exceptions",
] as const;

const MOVED_VERSION_ONE_PATHS = [
  "hone-records",
  "config/disciplines.json",
  "config/exceptions.json",
  "config/exceptions",
] as const;

const NOTHING_SELECTED_STAGE: EngineStageRequest = {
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

const EMPTY_CATALOGUE: SymptomCatalogue = {
  principles: [],
  rules: [],
  recordKinds: [],
  clauses: [],
  symptoms: [],
  checks: [],
  recipes: [],
  cases: [],
  namedBans: [],
};

const ZOD_RECORD = {
  dependency: "zod",
  nativeWay: "hand-written parsing at each adapter",
  whyNotEnough: "Each adapter would repeat its own checks.",
};

describe("createToolPorts", () => {
  it("reads and judges the working records under the records folder it is handed", () => {
    const paths = everyOk({ entries: MOVED_RECORDS_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [recordsFolder, versionOneSettingsFile, exceptionsFile, exceptionsFolder] = paths.value;
    const node = nodePorts();
    vi.mocked(node.fileText.exists).mockReturnValue("present");
    vi.mocked(node.directory.list).mockReturnValue({
      outcome: "ok",
      value: [{ name: "dependency-records.json", kind: "file" }],
    });
    vi.mocked(node.fileText.read).mockReturnValue({
      outcome: "ok",
      value:
        '{ "version": 2, "records": [{ "dependency": "zod", "nativeWay": "hand-written parsing at each adapter", "whyNotEnough": "Each adapter would repeat its own checks." }] }',
    });
    const ports = createToolPorts({
      ...node,
      recordsFolder,
      versionOneSettingsFile,
      exceptionsFile,
      exceptionsFolder,
    });
    const source = ports.recordsSourceOf({
      ...node,
      repoRoot: absoluteRootOf("/repo"),
      catalogue: EMPTY_CATALOGUE,
    });
    const read = source.read();
    assert(read.outcome === "ok");

    const reading = ports.recordsReader.recordsReadingOf({
      documents: read.value,
      catalogue: EMPTY_CATALOGUE,
      base: { measured: "no", base: { state: "not-given" } },
    });

    expect(reading).toMatchObject({
      outcome: "ok",
      value: {
        records: [
          {
            place: { file: "config/records/dependency-records.json", index: 0 },
            record: { kind: "dependency-record", ...ZOD_RECORD },
          },
        ],
        refused: [],
      },
    });
  });

  it("hands the node ports it is given on as the tool's own", () => {
    const paths = everyOk({ entries: TOOL_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [recordsFolder, versionOneSettingsFile, exceptionsFile, exceptionsFolder] = paths.value;
    const node = nodePorts();
    const ports = createToolPorts({
      ...node,
      recordsFolder,
      versionOneSettingsFile,
      exceptionsFile,
      exceptionsFolder,
    });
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

  it("hands on the version 1 paths it is given as the tool's own", () => {
    const paths = everyOk({ entries: MOVED_VERSION_ONE_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [recordsFolder, versionOneSettingsFile, exceptionsFile, exceptionsFolder] = paths.value;
    const node = nodePorts();

    const ports = createToolPorts({
      ...node,
      recordsFolder,
      versionOneSettingsFile,
      exceptionsFile,
      exceptionsFolder,
    });

    expect([ports.versionOneSettingsFile, ports.exceptionsFile, ports.exceptionsFolder]).toEqual([
      "config/disciplines.json",
      "config/exceptions.json",
      "config/exceptions",
    ]);
  });

  it("reads the base's version 1 selection at the settings file it is handed", () => {
    const paths = everyOk({ entries: MOVED_VERSION_ONE_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [recordsFolder, versionOneSettingsFile, exceptionsFile, exceptionsFolder] = paths.value;
    const node = nodePorts();
    vi.mocked(node.fileText.exists).mockReturnValue("absent");
    vi.mocked(node.git.textInBase).mockReturnValue({
      outcome: "ok",
      value: { presence: "absent-from-base" },
    });
    const repoRoot = absoluteRootOf("/repo");
    const source = createToolPorts({
      ...node,
      recordsFolder,
      versionOneSettingsFile,
      exceptionsFile,
      exceptionsFolder,
    }).recordsSourceOf({ ...node, repoRoot, catalogue: EMPTY_CATALOGUE });

    source.readAt({ revision: "origin/main" });

    expect(vi.mocked(node.git.textInBase).mock.calls).toContainEqual([
      { repoRoot, baseRevision: "origin/main", file: "config/disciplines.json" },
    ]);
  });

  it("reads a repository's exceptions at a base revision through the node git tree it was given", () => {
    const paths = everyOk({ entries: TOOL_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [recordsFolder, versionOneSettingsFile, exceptionsFile, exceptionsFolder] = paths.value;
    const node = nodePorts();
    const repoRoot = absoluteRootOf("/repo");
    const read = createToolPorts({
      ...node,
      recordsFolder,
      versionOneSettingsFile,
      exceptionsFile,
      exceptionsFolder,
    })
      .exceptionRepositoryOf({ repoRoot })
      .readAt({ revision: "origin/main" });
    expect({ read, asked: vi.mocked(node.gitTree.pathsAt).mock.calls }).toEqual({
      read: { outcome: "ok", value: [] },
      asked: [[{ repoRoot: "/repo", revision: "origin/main" }]],
    });
  });

  it("measures upgrade's engines from the installed measurement entry, over the node path it was given", async () => {
    const paths = everyOk({ entries: TOOL_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [recordsFolder, versionOneSettingsFile, exceptionsFile, exceptionsFolder] = paths.value;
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
    const ports = createToolPorts({
      ...node,
      recordsFolder,
      versionOneSettingsFile,
      exceptionsFile,
      exceptionsFolder,
    });
    const stages = ports.childMeasuredStagesOver({
      ports,
      locations: {
        repoRoot: absoluteRootOf("/repo"),
        installRoot: absoluteRootOf("/install"),
        moduleExtension: ".js",
        baseRevision: "origin/main",
      },
    });

    const measured = await stages.engines(NOTHING_SELECTED_STAGE);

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
