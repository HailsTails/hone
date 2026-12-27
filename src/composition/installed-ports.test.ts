import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../application/ports/file-system/directory-port.ts";
import type { DirectoryRemovalPort } from "../application/ports/file-system/directory-removal-port.ts";
import type { EntryKindPort } from "../application/ports/file-system/entry-kind-port.ts";
import type { FileCreationPort } from "../application/ports/file-system/file-creation-port.ts";
import type { FileRemovalPort } from "../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { GitCommitPort } from "../application/ports/git-commit-port.ts";
import type { GitPort, GitTreePort } from "../application/ports/git-port.ts";
import type { ModuleLoaderPort } from "../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../application/ports/host/path-port.ts";
import type { FoundTreeTextPort } from "../application/ports/upgrade/found-tree-text.ts";
import type { EngineStageRequest } from "../application/run/version-two-run.ts";
import { createRuleContent } from "../domain/language-layer/rule-content.ts";
import type {
  AuthorisedLocationKind,
  Symptom,
  SymptomCatalogue,
} from "../domain/language-layer/symptom-catalogue.ts";
import type { ExecutionFailure } from "../domain/process/execution-failure.ts";
import { createAbsoluteRoot } from "../domain/repository/absolute-path.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../domain/repository/changed-files.ts";
import { createCommit } from "../domain/repository/commit.ts";
import { createRepoPath } from "../domain/repository/repo-path.ts";
import { areRepoPaths } from "../domain/repository/repo-paths.ts";
import { createRuleSetName } from "../domain/rule-set/create-rule-set-name.ts";
import { TOOL_RULE_SET } from "../domain/rule-set/rule-set-facts.ts";
import { DEFAULT_CONVENTIONS } from "../domain/settings/conventions.ts";
import { createPathPort, type WorkingDirectory } from "../infrastructure/node/path-port.ts";
import type { ExecutionPort } from "../infrastructure/node/process/execution-port.ts";
import { createToolPorts, type NodePorts } from "./installed-ports.ts";
import type { ToolPaths } from "./tool-ports.ts";

const TOOL_PATHS = {
  recordsFolder: "hone-records",
  versionOneSettingsFile: "disciplines.json",
  exceptionsFile: "discipline-exceptions.json",
  exceptionsFolder: "discipline-exceptions",
};

const createNodePorts = (toolPaths: ToolPaths): NodePorts & ToolPaths => {
  const { recordsFolder, versionOneSettingsFile, exceptionsFile, exceptionsFolder } = toolPaths;
  return {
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
      trackedEntries: vi.fn<GitPort["trackedEntries"]>(),
      entriesNotInGit: vi.fn().mockReturnValue({ outcome: "ok", value: [] }),
      changedSince: vi.fn<GitPort["changedSince"]>(),
      textInBase: vi.fn<GitPort["textInBase"]>(),
      renamedSince: vi.fn<GitPort["renamedSince"]>(),
    },
    gitTree: {
      pathsAt: vi.fn<GitTreePort["pathsAt"]>().mockReturnValue({ outcome: "ok", value: [] }),
    },
    gitCommit: {
      readCommit: vi.fn<GitCommitPort["readCommit"]>(),
      readMergeBase: vi.fn<GitCommitPort["readMergeBase"]>(),
    },
    directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
    fileCreation: { createNew: vi.fn<FileCreationPort["createNew"]>() },
    fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
    directoryRemoval: { removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>() },
    entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
    measurementExecution: { run: vi.fn<ExecutionPort<"passed-through", "opened">["run"]>() },
    recordsFolder,
    versionOneSettingsFile,
    exceptionsFile,
    exceptionsFolder,
  };
};

const EMPTY_CATALOGUE: SymptomCatalogue = {
  principles: [],
  rules: [],
  recordKinds: [],
  reviewOnlyChecks: [],
  symptoms: [],
  checks: [],
  recipes: [],
  cases: [],
  namedBans: [],
};

const AUTHORISED_LOCATION: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const LOOP_KEYWORD: Symptom = {
  ruleSet: "hone",
  name: "loop-keyword",
  title: "Loop keyword",
  seen: "`for` or `while`.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const LOOPS_CATALOGUE: SymptomCatalogue = {
  ...EMPTY_CATALOGUE,
  recordKinds: [AUTHORISED_LOCATION],
  symptoms: [LOOP_KEYWORD],
  checks: [
    {
      name: "loops",
      symptom: LOOP_KEYWORD,
      page: "loop-keyword/loops.md",
      engines: [],
      forms: [],
      findingSpecifics: [],
    },
  ],
};

const LOOPS_NAMES_TEXT =
  '{ "version": 1, "clauses": [{ "clause": "CD-15#loops", "sight": { "kind": "one-symptom", "symptom": "loop-keyword" }, "checks": ["loop-keyword#loops"], "anchor": { "kind": "file" } }], "recordKinds": {} }';

const createLoopsNamesFileText = (): Pick<FileTextPort, "exists" | "read"> => ({
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
  read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: LOOPS_NAMES_TEXT }),
});

const LANDED_FILE = "config/records/authorised-locations/loop-keyword.json";

describe("createToolPorts", () => {
  it("hands the node ports it is given on as the tool's own", () => {
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    assert(areRepoPaths(TOOL_PATHS));
    const node = createNodePorts(TOOL_PATHS);

    const ports = createToolPorts({ ...node, settingsFile: settingsFile.value });

    expect([
      ports.path,
      ports.fileText,
      ports.modules,
      ports.git,
      ports.gitTree,
      ports.gitCommit,
      ports.directory,
    ]).toEqual([
      node.path,
      node.fileText,
      node.modules,
      node.git,
      node.gitTree,
      node.gitCommit,
      node.directory,
    ]);
    expect([
      ports.fileCreation,
      ports.fileRemoval,
      ports.directoryRemoval,
      ports.entryKind,
    ]).toEqual([node.fileCreation, node.fileRemoval, node.directoryRemoval, node.entryKind]);
  });

  it("reads and judges the working records under the records folder it is handed", () => {
    const zodRecord = {
      dependency: "zod",
      nativeWay: "hand-written parsing at each adapter",
      whyNotEnough: "Each adapter would repeat its own checks.",
    };
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    assert(areRepoPaths(TOOL_PATHS));
    const node = createNodePorts(TOOL_PATHS);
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
      settingsFile: settingsFile.value,
      recordsFolder: recordsFolder.value,
    });
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: EMPTY_CATALOGUE }],
    });
    const source = ports.recordsSourceOf({
      ...node,
      repoRoot: repoRoot.value,
      installRoot: repoRoot.value,
      content,
    });
    const read = source.read();
    assert(read.outcome === "ok");

    const reading = read.value.mapDocumentsToReading({
      documents: read.value.documents,
      content,
      base: { measured: "no", base: { state: "not-given" } },
    });

    expect(reading).toEqual({
      outcome: "ok",
      value: {
        records: [
          {
            place: { file: "config/records/dependency-records.json", index: 0 },
            record: { kind: "dependency-record", ...zodRecord },
          },
        ],
        refused: [],
        notes: [],
        base: { measured: "no", base: { state: "not-given" } },
      },
    });
  });

  it("names the settings file it is given, and hands it to the records reader's refusals", () => {
    const paths = {
      settingsFile: "config/hone.config.json",
      file: "hone-records/acme/debt/loop-keyword.json",
    };
    assert(areRepoPaths(paths));
    const { settingsFile, file } = paths;
    assert(areRepoPaths(TOOL_PATHS));
    const ports = createToolPorts({ ...createNodePorts(TOOL_PATHS), settingsFile });

    const reading = ports.recordsReader.recordsReadingOf({
      documents: [{ file, document: { version: 2, records: [] } }],
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: EMPTY_CATALOGUE }],
      }),
      base: { measured: "no", base: { state: "not-given" } },
    });

    expect([ports.settingsFile, reading]).toEqual([
      settingsFile,
      {
        outcome: "failed",
        error: [{ kind: "unknown-rule-set", file, ruleSet: "acme", settingsFile }],
      },
    ]);
  });

  it("hands on the version 1 paths it is given as the tool's own", () => {
    const versionOneSettingsFile = createRepoPath("config/disciplines.json");
    assert(versionOneSettingsFile.outcome === "ok");
    const exceptionsFile = createRepoPath("config/exceptions.json");
    assert(exceptionsFile.outcome === "ok");
    const exceptionsFolder = createRepoPath("config/exceptions");
    assert(exceptionsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    assert(areRepoPaths(TOOL_PATHS));
    const node = createNodePorts(TOOL_PATHS);

    const ports = createToolPorts({
      ...node,
      settingsFile: settingsFile.value,
      versionOneSettingsFile: versionOneSettingsFile.value,
      exceptionsFile: exceptionsFile.value,
      exceptionsFolder: exceptionsFolder.value,
    });

    expect([ports.versionOneSettingsFile, ports.exceptionsFile, ports.exceptionsFolder]).toEqual([
      "config/disciplines.json",
      "config/exceptions.json",
      "config/exceptions",
    ]);
  });

  it("reads the base's version 1 selection at the settings file it is handed", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");
    const versionOneSettingsFile = createRepoPath("config/disciplines.json");
    assert(versionOneSettingsFile.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    assert(areRepoPaths(TOOL_PATHS));
    const node = createNodePorts(TOOL_PATHS);
    vi.mocked(node.fileText.exists).mockReturnValue("absent");
    vi.mocked(node.git.textInBase).mockReturnValue({
      outcome: "ok",
      value: { presence: "absent-from-base" },
    });
    const ports = createToolPorts({
      ...node,
      settingsFile: settingsFile.value,
      versionOneSettingsFile: versionOneSettingsFile.value,
    });
    const source = ports.recordsSourceOf({
      ...node,
      repoRoot: repoRoot.value,
      installRoot: repoRoot.value,
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: EMPTY_CATALOGUE }],
      }),
    });

    source.readAt({ commit: commit.value });
    const asked = vi.mocked(node.git.textInBase).mock.calls;

    expect(asked).toContainEqual([
      { repoRoot: "/repo", commit: commit.value, file: "config/disciplines.json" },
    ]);
  });

  it("reads the working tree's version 1 selection at the settings file it is handed", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const versionOneSettingsFile = createRepoPath("config/disciplines.json");
    assert(versionOneSettingsFile.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    assert(areRepoPaths(TOOL_PATHS));
    const node = createNodePorts(TOOL_PATHS);
    vi.mocked(node.fileText.read).mockReturnValue({
      outcome: "failed",
      error: { kind: "unreadable", path: "/repo/config/disciplines.json", detail: "ENOENT" },
    });
    const ports = createToolPorts({
      ...node,
      settingsFile: settingsFile.value,
      versionOneSettingsFile: versionOneSettingsFile.value,
    });
    const repository = ports.selectionRepositoryOf({
      ...node,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      moduleExtension: ".ts",
    });

    repository.read();
    const asked = vi.mocked(node.fileText.read).mock.calls;

    expect(asked).toEqual([[{ path: "/repo/config/disciplines.json" }]]);
  });

  it("reads the found tree's version 1 selection at the settings file it is handed", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const versionOneSettingsFile = createRepoPath("config/disciplines.json");
    assert(versionOneSettingsFile.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    assert(areRepoPaths(TOOL_PATHS));
    const node = createNodePorts(TOOL_PATHS);
    const ports = createToolPorts({
      ...node,
      settingsFile: settingsFile.value,
      versionOneSettingsFile: versionOneSettingsFile.value,
    });
    const foundTree: FoundTreeTextPort = {
      readText: vi
        .fn<FoundTreeTextPort["readText"]>()
        .mockReturnValue({ outcome: "ok", value: { presence: "absent-from-tree" } }),
    };
    const entry = {
      kind: "authorised-location",
      clause: "CD-15#loops",
      file: "src/a.ts",
      reason: "kept",
    } as const;
    const createSource = ports.createFoundTreeRecordsSourceFactory({
      recordsSourceOf: () => ({ read: vi.fn(), readAt: vi.fn() }),
      exceptionsOf: () => ({ readAt: () => ({ outcome: "ok", value: [entry] }) }),
      foundTree,
    });
    const source = createSource({
      ...node,
      repoRoot: repoRoot.value,
      installRoot: repoRoot.value,
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: EMPTY_CATALOGUE }],
      }),
    });

    source.readAt();
    const asked = vi.mocked(foundTree.readText).mock.calls;

    expect(asked).toContainEqual([{ repoRoot: "/repo", file: "config/disciplines.json" }]);
  });

  it("reads a repository's version 1 exceptions at a base commit through the node git and git tree it was given", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    assert(areRepoPaths(TOOL_PATHS));
    const node = createNodePorts(TOOL_PATHS);
    vi.mocked(node.gitTree.pathsAt).mockReturnValue({
      outcome: "ok",
      value: [TOOL_PATHS.exceptionsFile],
    });
    vi.mocked(node.git.textInBase).mockReturnValue({
      outcome: "ok",
      value: { presence: "absent-from-base" },
    });
    const folderPathsAt = vi
      .fn<GitTreePort["pathsAt"]>()
      .mockReturnValue({ outcome: "ok", value: [] });
    const folderTextInBase = vi
      .fn<GitPort["textInBase"]>()
      .mockReturnValue({ outcome: "ok", value: { presence: "absent-from-base" } });
    const source = createToolPorts({ ...node, settingsFile: settingsFile.value }).recordsSourceOf({
      fileText: { exists: vi.fn<FileTextPort["exists"]>(), read: vi.fn<FileTextPort["read"]>() },
      directory: { list: vi.fn<DirectoryPort["list"]>() },
      git: { textInBase: folderTextInBase },
      gitTree: { pathsAt: folderPathsAt },
      path: node.path,
      repoRoot: repoRoot.value,
      installRoot: repoRoot.value,
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: EMPTY_CATALOGUE }],
      }),
    });

    const read = source.readAt({ commit: commit.value });
    const nodeTree = vi.mocked(node.gitTree.pathsAt).mock.calls;
    const nodeText = vi.mocked(node.git.textInBase).mock.calls;

    expect({ read, nodeTree, nodeText }).toEqual({
      read: { outcome: "ok", value: { documents: [], unmapped: [] } },
      nodeTree: [[{ repoRoot: "/repo", commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e" }]],
      nodeText: [
        [
          {
            repoRoot: "/repo",
            commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
            file: "discipline-exceptions.json",
          },
        ],
      ],
    });
  });

  it("reads the base's version 1 exceptions from the exceptions file it is handed, not the default one", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");

    const movedFile = createRepoPath("config/exceptions.json");
    assert(movedFile.outcome === "ok");
    const movedFolder = createRepoPath("config/exceptions");
    assert(movedFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    assert(areRepoPaths(TOOL_PATHS));
    const node = createNodePorts(TOOL_PATHS);
    vi.mocked(node.gitTree.pathsAt).mockReturnValue({
      outcome: "ok",
      value: [movedFile.value, TOOL_PATHS.exceptionsFile],
    });
    vi.mocked(node.git.textInBase).mockReturnValue({
      outcome: "ok",
      value: { presence: "absent-from-base" },
    });
    const source = createToolPorts({
      ...node,
      settingsFile: settingsFile.value,
      exceptionsFile: movedFile.value,
      exceptionsFolder: movedFolder.value,
    }).recordsSourceOf({
      fileText: { exists: vi.fn<FileTextPort["exists"]>(), read: vi.fn<FileTextPort["read"]>() },
      directory: { list: vi.fn<DirectoryPort["list"]>() },
      git: { textInBase: () => ({ outcome: "ok", value: { presence: "absent-from-base" } }) },
      gitTree: { pathsAt: () => ({ outcome: "ok", value: [] }) },
      path: node.path,
      repoRoot: repoRoot.value,
      installRoot: repoRoot.value,
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: EMPTY_CATALOGUE }],
      }),
    });

    source.readAt({ commit: commit.value });
    const asked = vi.mocked(node.git.textInBase).mock.calls;

    expect(asked).toEqual([
      [
        {
          repoRoot: "/repo",
          commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
          file: "config/exceptions.json",
        },
      ],
    ]);
  });

  it("finds the working exceptions under the exceptions file and folder it is handed", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");

    const exceptionsFile = createRepoPath("config/exceptions.json");
    assert(exceptionsFile.outcome === "ok");
    const exceptionsFolder = createRepoPath("config/exceptions");
    assert(exceptionsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    assert(areRepoPaths(TOOL_PATHS));
    const node = createNodePorts(TOOL_PATHS);
    vi.mocked(node.fileText.exists).mockReturnValue("present");
    const ports = createToolPorts({
      ...node,
      settingsFile: settingsFile.value,
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      exceptionsFile: exceptionsFile.value,
      exceptionsFolder: exceptionsFolder.value,
    });
    const repository = ports.exceptionRepositoryOf({ repoRoot: repoRoot.value });

    const entries = repository.read();

    expect(entries).toEqual({
      outcome: "failed",
      error: {
        kind: "records-in-both-layouts",
        path: "/repo/config/exceptions.json",
        folder: "/repo/config/exceptions",
      },
    });
  });

  it("lands a version 1 carve-out at a base commit under the records folder it is handed", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");

    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const carried = {
      kind: "authorised-location",
      clause: "CD-15#loops",
      file: "src/a.ts",
      reason: "kept",
    };
    assert(areRepoPaths(TOOL_PATHS));
    const node = createNodePorts(TOOL_PATHS);
    vi.mocked(node.gitTree.pathsAt).mockReturnValue({
      outcome: "ok",
      value: [TOOL_PATHS.exceptionsFile],
    });
    vi.mocked(node.git.textInBase).mockReturnValue({
      outcome: "ok",
      value: {
        presence: "present-in-base",
        text: '{ "version": 1, "exceptions": [{ "kind": "authorised-location", "clause": "CD-15#loops", "file": "src/a.ts", "reason": "kept" }] }',
      },
    });
    const source = createToolPorts({
      ...node,
      settingsFile: settingsFile.value,
      recordsFolder: recordsFolder.value,
    }).recordsSourceOf({
      fileText: createLoopsNamesFileText(),
      directory: { list: vi.fn<DirectoryPort["list"]>() },
      git: {
        textInBase: () => ({ outcome: "ok", value: { presence: "absent-from-base" } }),
      },
      gitTree: { pathsAt: () => ({ outcome: "ok", value: [] }) },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      repoRoot: repoRoot.value,
      installRoot: repoRoot.value,
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: LOOPS_CATALOGUE }],
      }),
    });

    const records = [{ answers: "loop-keyword#loops", file: "src/a.ts", carried }];

    const read = source.readAt({ commit: commit.value });

    expect(read).toEqual({
      outcome: "ok",
      value: {
        documents: [{ file: LANDED_FILE, document: { version: 2, records } }],
        unmapped: [],
      },
    });
  });

  it("lands the carve-outs of a found tree at its base under the records folder it is handed", () => {
    const loopsEntry = {
      kind: "authorised-location",
      clause: "CD-15#loops",
      file: "src/a.ts",
      reason: "kept",
    } as const;
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    assert(areRepoPaths(TOOL_PATHS));
    const node = createNodePorts(TOOL_PATHS);
    const createSource = createToolPorts({
      ...node,
      settingsFile: settingsFile.value,
      recordsFolder: recordsFolder.value,
    }).createFoundTreeRecordsSourceFactory({
      recordsSourceOf: () => ({
        read: () => ({
          outcome: "ok",
          value: { documents: [], mapDocumentsToReading: vi.fn(), mapEditToWritten: vi.fn() },
        }),
        readAt: () => ({ outcome: "ok", value: { documents: [], unmapped: [] } }),
      }),
      exceptionsOf: () => ({ readAt: () => ({ outcome: "ok", value: [loopsEntry] }) }),
      foundTree: { readText: () => ({ outcome: "ok", value: { presence: "absent-from-tree" } }) },
    });
    const source = createSource({
      fileText: createLoopsNamesFileText(),
      directory: { list: vi.fn<DirectoryPort["list"]>() },
      git: { textInBase: vi.fn<GitPort["textInBase"]>() },
      gitTree: { pathsAt: vi.fn<GitTreePort["pathsAt"]>() },
      path: createPathPort({ flavour: "posix", workingDirectory: vi.fn<WorkingDirectory>() }),
      repoRoot: repoRoot.value,
      installRoot: repoRoot.value,
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: LOOPS_CATALOGUE }],
      }),
    });

    const atBase = source.readAt();

    expect(atBase).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: LANDED_FILE,
            document: {
              version: 2,
              records: [{ answers: "loop-keyword#loops", file: "src/a.ts", carried: loopsEntry }],
            },
          },
        ],
        unmapped: [],
      },
    });
  });

  it("measures upgrade's engines from the installed measurement entry, over the node path it was given, passing no records commit", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    assert(areRepoPaths(TOOL_PATHS));
    const node = createNodePorts(TOOL_PATHS);
    vi.mocked(node.path.join).mockReturnValue("/install/src/measure-engines.process.js");
    const refused: ExecutionFailure = {
      kind: "launch-failed",
      parserText: { kind: "parser-text", parser: "node", text: "launch refused" },
      stdout: "",
      stderr: "",
    };
    vi.mocked(node.measurementExecution.run).mockReturnValue({ outcome: "failed", error: refused });
    const ports = createToolPorts({ ...node, settingsFile: settingsFile.value });
    const stages = ports.childMeasuredStagesOver({
      ports,
      locations: {
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
        moduleExtension: ".js",
      },
    });
    const stage: EngineStageRequest = {
      settings: {
        selection: { selected: [] },
        eslintConfigLookup: { lookup: "detected" },
        conventions: DEFAULT_CONVENTIONS,
        eslintProjectionKind: "mjs",
      },
      answered: [],
      tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      checks: [],
    };

    const measured = await stages.engines(stage);

    expect(measured).toEqual({
      outcome: "failed",
      error: {
        context: "measurement",
        failure: { kind: "measurement-unfinished", failure: refused },
      },
    });
    expect(node.path.join).toHaveBeenCalledExactlyOnceWith({
      segments: ["/install", "src", "measure-engines.process.js"],
    });
    expect(node.measurementExecution.run).toHaveBeenCalledExactlyOnceWith({
      arguments: ["/install/src/measure-engines.process.js", "/install", "/repo"],
      input: '{"tracked":[],"unchecked":[],"declaredConfigRoots":[]}',
    });
  });

  it("hands the settings file it is given to the base comparability read of its stages", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");
    assert(areRepoPaths(TOOL_PATHS));
    const node = createNodePorts(TOOL_PATHS);
    vi.mocked(node.git.textInBase).mockReturnValue({
      outcome: "ok",
      value: { presence: "absent-from-base" },
    });
    const ports = createToolPorts({ ...node, settingsFile: settingsFile.value });
    const stages = ports.stagesOver({
      ports,
      locations: {
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
        moduleExtension: ".ts",
      },
    });
    const reads = stages.reads({
      base: { measured: "yes", commit: commit.value, provenance: "in-history" },
    });

    const comparability = reads.comparability();
    const asked = vi.mocked(node.git.textInBase).mock.calls;

    expect({ comparability, asked }).toEqual({
      comparability: { comparable: "no", touched: { measured: "later-change" } },
      asked: [
        [
          {
            repoRoot: "/repo",
            commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
            file: "config/hone.config.json",
          },
        ],
      ],
    });
  });

  it("hands the settings file it is given to the base comparability read of its child measured stages", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");
    assert(areRepoPaths(TOOL_PATHS));
    const node = createNodePorts(TOOL_PATHS);
    vi.mocked(node.git.textInBase).mockReturnValue({
      outcome: "ok",
      value: { presence: "absent-from-base" },
    });
    const ports = createToolPorts({ ...node, settingsFile: settingsFile.value });
    const stages = ports.childMeasuredStagesOver({
      ports,
      locations: {
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
        moduleExtension: ".ts",
      },
    });
    const reads = stages.reads({
      base: { measured: "yes", commit: commit.value, provenance: "in-history" },
    });

    const comparability = reads.comparability();
    const asked = vi.mocked(node.git.textInBase).mock.calls;

    expect({ comparability, asked }).toEqual({
      comparability: { comparable: "no", touched: { measured: "later-change" } },
      asked: [
        [
          {
            repoRoot: "/repo",
            commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
            file: "config/hone.config.json",
          },
        ],
      ],
    });
  });

  it("reads version 1's names beside the tool's catalogue it reads", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    assert(areRepoPaths(TOOL_PATHS));
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const ports = createToolPorts({
      ...createNodePorts(TOOL_PATHS),
      settingsFile: settingsFile.value,
    });

    const catalogue = ports.boundCatalogueOf({
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: '{ "version": 1, "clauses": [] }' }),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      ruleSetRoot: installRoot.value,
      ruleSet: "hone",
      installRoot: installRoot.value,
      inheritedRecordKinds: [],
    });

    expect(catalogue).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/install/src/infrastructure/upgrade/version-one-names/version-one-names.json",
        detail: {
          kind: "version-one-names",
          faults: [{ kind: "field-refused", path: ["recordKinds"], refusal: { kind: "missing" } }],
        },
      },
    });
  });

  it("reads version 1's names beside a team's catalogue its settings sources read", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const ruleSetRoot = createAbsoluteRoot("/repo/team-rules");
    assert(ruleSetRoot.outcome === "ok");
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    assert(areRepoPaths(TOOL_PATHS));
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const node = createNodePorts(TOOL_PATHS);
    const ports = createToolPorts({ ...node, settingsFile: settingsFile.value });

    const catalogue = ports
      .settingsSourcesOf({
        fileText: {
          exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
          read: vi
            .fn<FileTextPort["read"]>()
            .mockReturnValueOnce({ outcome: "ok", value: '{ "version": 1, "clauses": [] }' }),
          write: vi.fn<FileTextPort["write"]>(),
        },
        directory: node.directory,
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
        moduleExtension: ".ts",
        toolRecordKinds: [],
      })
      .catalogue({ ruleSetRoot: ruleSetRoot.value, ruleSet: { name: team.value } });

    expect(catalogue).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/repo/team-rules/rules/version-one-names.json",
        detail: {
          kind: "version-one-names",
          faults: [{ kind: "field-refused", path: ["recordKinds"], refusal: { kind: "missing" } }],
        },
      },
    });
  });
});
