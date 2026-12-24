import { assert, describe, expect, it, vi } from "vitest";

import type { BaseReads } from "../application/ports/base-reads.ts";
import type { DirectoryPort } from "../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { GitPort } from "../application/ports/git-port.ts";
import type { ModuleLoaderPort } from "../application/ports/host/module-loader-port.ts";
import type { ProcessPort } from "../application/ports/host/process-port.ts";
import type { ExceptionRepository } from "../application/ports/records/exception-repository.ts";
import type { RecordsReader } from "../application/ports/records/records-reader.ts";
import type { CreateFoundTreeRecordsSource } from "../application/ports/records/records-source-of.ts";
import type { SelectionRepository } from "../application/ports/selection/selection-repository.ts";
import type { VersionOneCommandRequest } from "../application/ports/version-one-command-request.ts";
import { createRuleContent } from "../domain/language-layer/rule-content.ts";
import type { Check, SymptomCatalogue } from "../domain/language-layer/symptom-catalogue.ts";
import type { RecordsReading } from "../domain/records/hone-records/hone-record.ts";
import { createAbsoluteRoot } from "../domain/repository/absolute-path.ts";
import { createRepoPath } from "../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../domain/rule-set/clause-address.ts";
import type { SelectionReading } from "../domain/settings/selection/selection.ts";
import { SETTINGS_FILE_FORMAT } from "../infrastructure/hone-config-file/settings-file.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import { commandOf } from "./composed-command.ts";
import type { ToolInvocation, ToolPaths } from "./tool-ports.ts";
import {
  createFoundTreeReach,
  createUpgradeFiles,
  createUpgradeInput,
  createUpgradeReportPointers,
  createVersionOneReads,
  UPGRADE,
  type UpgradeCommandPorts,
  VERSION_TWO_UPGRADE,
} from "./upgrade-command.ts";

const SELECTION = '{ "version": 1, "ruleSets": {}, "clauses": { "CD-15#loops": "walker" } }';

const PORTS = {
  gitTree: { pathsAt: vi.fn() },
  gitCommit: { readCommit: vi.fn(), readMergeBase: vi.fn() },
  directory: { list: vi.fn(), create: vi.fn() },
  recordsSourceOf: vi.fn(),
  stagesOver: vi.fn(),
  childMeasuredStagesOver: vi.fn(),
  fileCreation: { createNew: vi.fn() },
  fileRemoval: { remove: vi.fn() },
  directoryRemoval: { removeEmpty: vi.fn() },
  entryKind: { kindOf: vi.fn() },
  createFoundTreeRecordsSourceFactory: vi.fn(),
  mapLoadFailureToDetail: vi.fn(),
  recordsReader: { recordsReadingOf: vi.fn() },
  recordsEditor: {
    documentsWithAdded: vi.fn(),
    placeOfAddition: vi.fn(),
    documentsWithRepointed: vi.fn(),
    mapRecountsToDocuments: vi.fn(),
    documentsWithRemoved: vi.fn(),
    replaceRecord: vi.fn(),
  },
  boundCatalogueOf: vi.fn(),
  settingsFormat: {
    fileOf: vi.fn(),
    mapSettingsToDocument: vi.fn(),
    mapDocumentToText: vi.fn(),
    readLayersObjectForm: vi.fn(),
    mapLayersToDocument: vi.fn(),
  },
  settingsSourcesOf: vi.fn(),
  checkPieceSourceOf: vi.fn(),
  namedEngine: { load: vi.fn() },
  versionOneProjectionOf: vi.fn(),
};

const TRACKED_FILE = "src/a.ts";

const RECORD_FILE = "hone-records/debt/loop-keyword.json";

const createPortsAt = (paths: ToolPaths) => ({ ...PORTS, ...paths });

const GIT_FAILED = {
  outcome: "failed",
  error: { kind: "git-failed", command: "git ls-files", detail: "not a git repository" },
} as const;

const createCommandRequest = (request: {
  readonly arguments: readonly string[];
  readonly git: GitPort;
}): VersionOneCommandRequest & ToolInvocation => ({
  process: {
    arguments: request.arguments,
    writeOut: vi.fn<ProcessPort["writeOut"]>(),
    writeError: vi.fn<ProcessPort["writeError"]>(),
    exitWith: vi.fn<ProcessPort["exitWith"]>(),
  },
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
  fileText: {
    read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: SELECTION }),
    exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
    write: vi.fn<FileTextPort["write"]>(),
  },
  modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
  git: request.git,
  exceptionRepositoryOf: vi.fn(),
  exceptionEntryParser: {
    parseExceptionEntries: vi.fn(),
    importedEntriesIn: vi.fn(),
    importSourcesOf: vi.fn(),
  },
  selectionRepositoryOf: vi.fn(),
  shownPathOfRepository: vi.fn(),
  moduleUrl: "file:///install/src/hone.ts",
  remedyInvocation: "installed-hone",
});

const createGitListing = (listed: ReturnType<GitPort["trackedPaths"]>): GitPort => ({
  trackedPaths: vi.fn<GitPort["trackedPaths"]>().mockReturnValue(listed),
  changedSince: vi.fn<GitPort["changedSince"]>(),
  textInBase: vi.fn<GitPort["textInBase"]>(),
  renamedSince: vi.fn<GitPort["renamedSince"]>(),
});

describe("the upgrade command", () => {
  it("exits 2 with an arguments-invalid line, reading nothing, when --repo has no value", async () => {
    const defaultRecordsFolder = createRepoPath("hone-records");
    assert(defaultRecordsFolder.outcome === "ok");
    const defaultVersionOneSettingsFile = createRepoPath("disciplines.json");
    assert(defaultVersionOneSettingsFile.outcome === "ok");
    const defaultExceptionsFile = createRepoPath("discipline-exceptions.json");
    assert(defaultExceptionsFile.outcome === "ok");
    const defaultExceptionsFolder = createRepoPath("discipline-exceptions");
    assert(defaultExceptionsFolder.outcome === "ok");
    const portsWithPaths = createPortsAt({
      recordsFolder: defaultRecordsFolder.value,
      versionOneSettingsFile: defaultVersionOneSettingsFile.value,
      exceptionsFile: defaultExceptionsFile.value,
      exceptionsFolder: defaultExceptionsFolder.value,
    });
    const command = createCommandRequest({
      arguments: ["--repo"],
      git: createGitListing(GIT_FAILED),
    });
    const upgrade = commandOf({ tool: UPGRADE, ports: { ...command, ...portsWithPaths } });

    await upgrade(command);

    const writes = vi.mocked(command.process.writeOut).mock.calls;
    const exits = vi.mocked(command.process.exitWith).mock.calls;

    expect(writes).toEqual([
      [{ text: "load failure: arguments-invalid --repo needs a value, as in --repo <dir>\n" }],
    ]);
    expect(exits).toEqual([[{ code: 2 }]]);
  });

  it("exits 2 with a git-failed line when the tracked files cannot be listed", async () => {
    const defaultRecordsFolder = createRepoPath("hone-records");
    assert(defaultRecordsFolder.outcome === "ok");
    const defaultVersionOneSettingsFile = createRepoPath("disciplines.json");
    assert(defaultVersionOneSettingsFile.outcome === "ok");
    const defaultExceptionsFile = createRepoPath("discipline-exceptions.json");
    assert(defaultExceptionsFile.outcome === "ok");
    const defaultExceptionsFolder = createRepoPath("discipline-exceptions");
    assert(defaultExceptionsFolder.outcome === "ok");
    const portsWithPaths = createPortsAt({
      recordsFolder: defaultRecordsFolder.value,
      versionOneSettingsFile: defaultVersionOneSettingsFile.value,
      exceptionsFile: defaultExceptionsFile.value,
      exceptionsFolder: defaultExceptionsFolder.value,
    });
    const command = createCommandRequest({
      arguments: ["--repo", "/repo"],
      git: createGitListing(GIT_FAILED),
    });
    const upgrade = commandOf({ tool: UPGRADE, ports: { ...command, ...portsWithPaths } });

    await upgrade(command);

    const writes = vi.mocked(command.process.writeOut).mock.calls;
    const exits = vi.mocked(command.process.exitWith).mock.calls;

    expect(writes).toEqual([
      [{ text: "load failure: git-failed git ls-files: not a git repository\n" }],
    ]);
    expect(exits).toEqual([[{ code: 2 }]]);
  });
});

describe("the upgrade command on a version 2 repository", () => {
  it("says there is nothing to upgrade, writing nothing, when layers are not in the object form", async () => {
    const write = vi.fn<FileTextPort["write"]>();
    const command = {
      ...createCommandRequest({
        arguments: ["--repo", "/repo"],
        git: createGitListing(GIT_FAILED),
      }),
      fileText: {
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({
          outcome: "ok",
          value: '{ "version": 2, "ruleSets": {}, "checks": {} }',
        }),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        write,
      },
    };
    const upgrade = commandOf({
      tool: VERSION_TWO_UPGRADE,
      ports: { ...command, directory: PORTS.directory, settingsFormat: SETTINGS_FILE_FORMAT },
    });

    await upgrade(command);

    const writes = vi.mocked(command.process.writeOut).mock.calls;
    const exits = vi.mocked(command.process.exitWith).mock.calls;
    const written = write.mock.calls;

    expect({ writes, exits, written }).toEqual({
      writes: [
        [
          {
            text: "nothing to upgrade: the settings and rule sets already hold this version's format\n",
          },
        ],
      ],
      exits: [[{ code: 0 }]],
      written: [],
    });
  });

  it("rewrites layers in the object form as the ordered list, each layer named by its role", async () => {
    const write = vi
      .fn<FileTextPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const command = {
      ...createCommandRequest({
        arguments: ["--repo", "/repo"],
        git: createGitListing(GIT_FAILED),
      }),
      fileText: {
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({
            outcome: "ok",
            value:
              '{\n\t"version": 2,\n\t"ruleSets": {},\n\t"checks": {},\n\t"layers": { "adapters": ["src/adapters"], "domain": ["src/domain"] }\n}\n',
          })
          .mockReturnValue({
            outcome: "ok",
            value:
              '{ "version": 2, "ruleSets": {}, "checks": {}, "layers": [{ "name": "domain", "role": "domain", "folders": ["src/domain"] }] }',
          }),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        write,
      },
    };
    const upgrade = commandOf({
      tool: VERSION_TWO_UPGRADE,
      ports: { ...command, directory: PORTS.directory, settingsFormat: SETTINGS_FILE_FORMAT },
    });

    await upgrade(command);

    const writes = vi.mocked(command.process.writeOut).mock.calls;
    const exits = vi.mocked(command.process.exitWith).mock.calls;
    const written = write.mock.calls;

    expect({ writes, exits, written }).toEqual({
      writes: [
        [
          {
            text: "rewrote layers in hone.config.json from the earlier object form, with no change in meaning; commit what it wrote\n",
          },
        ],
      ],
      exits: [[{ code: 0 }]],
      written: [
        [
          {
            path: "/repo/hone.config.json",
            text: '{\n\t"version": 2,\n\t"ruleSets": {},\n\t"checks": {},\n\t"layers": [\n\t\t{\n\t\t\t"name": "domain",\n\t\t\t"role": "domain",\n\t\t\t"folders": [\n\t\t\t\t"src/domain"\n\t\t\t]\n\t\t},\n\t\t{\n\t\t\t"name": "adapters",\n\t\t\t"role": "adapters",\n\t\t\t"folders": [\n\t\t\t\t"src/adapters"\n\t\t\t]\n\t\t}\n\t]\n}\n',
          },
        ],
      ],
    });
  });

  it("exits 2 naming the file when the object form holds a layer it never had", async () => {
    const command = {
      ...createCommandRequest({
        arguments: ["--repo", "/repo"],
        git: createGitListing(GIT_FAILED),
      }),
      fileText: {
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({
          outcome: "ok",
          value:
            '{ "version": 2, "ruleSets": {}, "checks": {}, "layers": { "ports": ["src/ports"] } }',
        }),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        write: vi.fn<FileTextPort["write"]>(),
      },
    };
    const upgrade = commandOf({
      tool: VERSION_TWO_UPGRADE,
      ports: { ...command, directory: PORTS.directory, settingsFormat: SETTINGS_FILE_FORMAT },
    });

    await upgrade(command);

    const writes = vi.mocked(command.process.writeOut).mock.calls;
    const exits = vi.mocked(command.process.exitWith).mock.calls;

    expect({ writes, exits }).toEqual({
      writes: [
        [
          {
            text: 'load failure: file-malformed /repo/hone.config.json ✖ Unrecognized key: "ports"\n',
          },
        ],
      ],
      exits: [[{ code: 2 }]],
    });
  });
});

describe("the upgrade command on a version 2 repository holding items with facts in their pages", () => {
  it("rewrites the page without its json block and writes the facts beside it, printing each file written", async () => {
    const acmeSettings = '{ "version": 2, "ruleSets": { "acme": "tools/acme" }, "checks": {} }';
    const factsInPage = '# A\n\n```json\n{ "kind": "walker" }\n```\n\nSome prose.\n';
    const write = vi
      .fn<FileTextPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const command = {
      ...createCommandRequest({
        arguments: ["--repo", "/repo"],
        git: createGitListing(GIT_FAILED),
      }),
      fileText: {
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: acmeSettings })
          .mockReturnValueOnce({ outcome: "ok", value: acmeSettings })
          .mockReturnValueOnce({ outcome: "ok", value: factsInPage }),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        write,
      },
    };
    const list = vi
      .fn<DirectoryPort["list"]>()
      .mockReturnValueOnce({ outcome: "ok", value: [{ name: "typescript", kind: "directory" }] })
      .mockReturnValueOnce({ outcome: "ok", value: [{ name: "symptoms", kind: "directory" }] })
      .mockReturnValueOnce({ outcome: "ok", value: [{ name: "a.md", kind: "file" }] });
    const upgrade = commandOf({
      tool: VERSION_TWO_UPGRADE,
      ports: {
        ...command,
        directory: {
          create: vi
            .fn<DirectoryPort["create"]>()
            .mockReturnValue({ outcome: "ok", value: undefined }),
          list,
        },
        settingsFormat: SETTINGS_FILE_FORMAT,
      },
    });

    await upgrade(command);

    expect(command.process.writeOut).toHaveBeenCalledExactlyOnceWith({
      text: "wrote tools/acme/rules/typescript/symptoms/a.json\nwrote tools/acme/rules/typescript/symptoms/a.md\nmoved the rule set items above into this version's files, with no change in meaning; commit what it wrote\n",
    });
    expect(command.process.exitWith).toHaveBeenCalledExactlyOnceWith({ code: 0 });
    expect(write).toHaveBeenNthCalledWith(1, {
      path: "/repo/tools/acme/rules/typescript/symptoms/a.json",
      text: '{ "kind": "walker" }\n',
    });
    expect(write).toHaveBeenNthCalledWith(2, {
      path: "/repo/tools/acme/rules/typescript/symptoms/a.md",
      text: "# A\n\nSome prose.\n",
    });
  });
});

describe("createUpgradeFiles", () => {
  it("names hone.config.json as the settings file and disciplines.eslint.mjs as version 1's projection", () => {
    const files = createUpgradeFiles();

    expect(files).toEqual({
      outcome: "ok",
      value: {
        settingsFile: "hone.config.json",
        versionOneProjectionFile: "disciplines.eslint.mjs",
      },
    });
  });
});

describe("createUpgradeInput", () => {
  it("hands the upgrade the settings file, projection file and records folder it is given, reading each settings file where it is given", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const versionOneSettingsFile = createRepoPath("config/disciplines.json");
    assert(versionOneSettingsFile.outcome === "ok");
    const exceptionsFile = createRepoPath("config/exceptions.json");
    assert(exceptionsFile.outcome === "ok");
    const exceptionsFolder = createRepoPath("config/exceptions");
    assert(exceptionsFolder.outcome === "ok");
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");
    const versionOneProjectionFile = createRepoPath("packages/a/disciplines.eslint.mjs");
    assert(versionOneProjectionFile.outcome === "ok");
    const command = createCommandRequest({ arguments: [], git: createGitListing(GIT_FAILED) });
    const ports = {
      ...command,
      ...createPortsAt({
        recordsFolder: recordsFolder.value,
        versionOneSettingsFile: versionOneSettingsFile.value,
        exceptionsFile: exceptionsFile.value,
        exceptionsFolder: exceptionsFolder.value,
      }),
    };
    const placed = {
      ports,
      command,
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
    };
    const pointers = createUpgradeReportPointers(placed);

    const input = createUpgradeInput({
      ...placed,
      pointers: pointers,
      settingsFile: settingsFile.value,
      versionOneProjectionFile: versionOneProjectionFile.value,
    });

    const settingsText = input.settingsText.read();
    const runSettings = input.runSettingsOf({ repoRoot: repoRoot.value });

    const settingsRead = vi.mocked(command.fileText.read).mock.calls;

    expect({
      settingsFile: input.settingsFile,
      versionOneProjectionFile: input.versionOneProjectionFile,
      recordsFolder: input.recordsFolder,
      settingsText,
      runSettings,
      settingsRead,
    }).toEqual({
      settingsFile: "config/hone.config.json",
      versionOneProjectionFile: "packages/a/disciplines.eslint.mjs",
      recordsFolder: "config/records",
      settingsText: { outcome: "ok", value: SELECTION },
      runSettings: {
        outcome: "ok",
        value: { reportOutput: "full", assessment: { forfeiture: "this-run" } },
      },
      settingsRead: [
        [{ path: "/install/package.json" }],
        [{ path: "/repo/config/hone.config.json" }],
        [{ path: "/repo/config/disciplines.json" }],
      ],
    });
  });
});

describe("createUpgradeReportPointers", () => {
  it("gives the upgrade proof a page formatter relative to the adopter repository", () => {
    const defaultRecordsFolder = createRepoPath("hone-records");
    assert(defaultRecordsFolder.outcome === "ok");
    const defaultVersionOneSettingsFile = createRepoPath("disciplines.json");
    assert(defaultVersionOneSettingsFile.outcome === "ok");
    const defaultExceptionsFile = createRepoPath("discipline-exceptions.json");
    assert(defaultExceptionsFile.outcome === "ok");
    const defaultExceptionsFolder = createRepoPath("discipline-exceptions");
    assert(defaultExceptionsFolder.outcome === "ok");
    const portsWithPaths = createPortsAt({
      recordsFolder: defaultRecordsFolder.value,
      versionOneSettingsFile: defaultVersionOneSettingsFile.value,
      exceptionsFile: defaultExceptionsFile.value,
      exceptionsFolder: defaultExceptionsFolder.value,
    });
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const command = createCommandRequest({ arguments: [], git: createGitListing(GIT_FAILED) });
    const located = { repoRoot: repoRoot.value, installRoot: installRoot.value };

    const pointers = createUpgradeReportPointers({
      command,
      ports: { ...command, ...portsWithPaths },
      located,
    });

    const page = pointers.showPage({ target: "/install/rules/typescript/symptoms/rebinding.md" });

    expect(page).toBe("../install/rules/typescript/symptoms/rebinding.md");
  });
});

describe("createFoundTreeReach", () => {
  it("measures in a child process, over git that counts the files the upgrade wrote as tracked and not those it removes", () => {
    const defaultRecordsFolder = createRepoPath("hone-records");
    assert(defaultRecordsFolder.outcome === "ok");
    const defaultVersionOneSettingsFile = createRepoPath("disciplines.json");
    assert(defaultVersionOneSettingsFile.outcome === "ok");
    const defaultExceptionsFile = createRepoPath("discipline-exceptions.json");
    assert(defaultExceptionsFile.outcome === "ok");
    const defaultExceptionsFolder = createRepoPath("discipline-exceptions");
    assert(defaultExceptionsFolder.outcome === "ok");
    const portsWithPaths = createPortsAt({
      recordsFolder: defaultRecordsFolder.value,
      versionOneSettingsFile: defaultVersionOneSettingsFile.value,
      exceptionsFile: defaultExceptionsFile.value,
      exceptionsFolder: defaultExceptionsFolder.value,
    });
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const trackedFile = createRepoPath(TRACKED_FILE);
    assert(trackedFile.outcome === "ok");
    const writtenFile = createRepoPath("hone.eslint.d.mts");
    assert(writtenFile.outcome === "ok");
    const command = createCommandRequest({
      arguments: [],
      git: createGitListing({ outcome: "ok", value: [trackedFile.value] }),
    });
    const childMeasuredStagesOver = vi.fn<UpgradeCommandPorts["childMeasuredStagesOver"]>();

    createFoundTreeReach({
      ports: { ...command, ...portsWithPaths, childMeasuredStagesOver },
      command,
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
      written: [writtenFile.value],
      removed: [trackedFile.value],
    });

    const handedCall = childMeasuredStagesOver.mock.calls[0];
    assert.isDefined(handedCall);
    const [handed] = handedCall;
    const trackedPaths = handed.ports.git.trackedPaths({ repoRoot: repoRoot.value });

    expect(trackedPaths).toEqual({
      outcome: "ok",
      value: [writtenFile.value],
    });
  });

  it("hands the found tree's records source the repository root and the content it is handed", () => {
    const defaultRecordsFolder = createRepoPath("hone-records");
    assert(defaultRecordsFolder.outcome === "ok");
    const defaultVersionOneSettingsFile = createRepoPath("disciplines.json");
    assert(defaultVersionOneSettingsFile.outcome === "ok");
    const defaultExceptionsFile = createRepoPath("discipline-exceptions.json");
    assert(defaultExceptionsFile.outcome === "ok");
    const defaultExceptionsFolder = createRepoPath("discipline-exceptions");
    assert(defaultExceptionsFolder.outcome === "ok");
    const portsWithPaths = createPortsAt({
      recordsFolder: defaultRecordsFolder.value,
      versionOneSettingsFile: defaultVersionOneSettingsFile.value,
      exceptionsFile: defaultExceptionsFile.value,
      exceptionsFolder: defaultExceptionsFolder.value,
    });
    const trackedFile = createRepoPath(TRACKED_FILE);
    assert(trackedFile.outcome === "ok");
    const writtenRecord = createRepoPath(RECORD_FILE);
    assert(writtenRecord.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const catalogue: SymptomCatalogue = {
      principles: [],
      rules: [],
      cases: [],
      recipes: [],
      recordKinds: [],
      symptoms: [],
      reviewOnlyChecks: [],
      namedBans: [],
      checks: [],
    };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });
    const command = createCommandRequest({
      arguments: [],
      git: createGitListing({ outcome: "ok", value: [trackedFile.value] }),
    });
    const foundSource = vi.fn<CreateFoundTreeRecordsSource>().mockReturnValue({
      read: () => ({ outcome: "ok", value: [] }),
      readAt: () => ({ outcome: "ok", value: { documents: [], unmapped: [] } }),
    });
    const reach = createFoundTreeReach({
      ports: {
        ...command,
        ...portsWithPaths,
        createFoundTreeRecordsSourceFactory: () => foundSource,
        recordsReader: {
          recordsReadingOf: () => ({ outcome: "failed", error: [] }),
        },
      },
      command,
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
      written: [writtenRecord.value],
      removed: [],
    });

    reach.stages.records({
      content,
      recordsAtBase: vi.fn<BaseReads["records"]>(),
    });
    const handedCall = foundSource.mock.calls[0];
    assert.isDefined(handedCall);
    const [handed] = handedCall;

    expect({ repoRoot: handed.repoRoot, content: handed.content }).toEqual({
      repoRoot: repoRoot.value,
      content,
    });
  });

  it("judges the found tree's entries as the base against the content it is handed", () => {
    const defaultRecordsFolder = createRepoPath("hone-records");
    assert(defaultRecordsFolder.outcome === "ok");
    const defaultVersionOneSettingsFile = createRepoPath("disciplines.json");
    assert(defaultVersionOneSettingsFile.outcome === "ok");
    const defaultExceptionsFile = createRepoPath("discipline-exceptions.json");
    assert(defaultExceptionsFile.outcome === "ok");
    const defaultExceptionsFolder = createRepoPath("discipline-exceptions");
    assert(defaultExceptionsFolder.outcome === "ok");
    const portsWithPaths = createPortsAt({
      recordsFolder: defaultRecordsFolder.value,
      versionOneSettingsFile: defaultVersionOneSettingsFile.value,
      exceptionsFile: defaultExceptionsFile.value,
      exceptionsFolder: defaultExceptionsFolder.value,
    });
    const trackedFile = createRepoPath(TRACKED_FILE);
    assert(trackedFile.outcome === "ok");
    const writtenRecord = createRepoPath(RECORD_FILE);
    assert(writtenRecord.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const nothingRead: RecordsReading = {
      records: [],
      refused: [],
      notes: [],
      base: { measured: "yes", placements: [] },
    };
    const content = createRuleContent<Check>({ catalogues: [] });
    const command = createCommandRequest({
      arguments: [],
      git: createGitListing({ outcome: "ok", value: [trackedFile.value] }),
    });
    const recordsReadingOf = vi
      .fn<RecordsReader["recordsReadingOf"]>()
      .mockReturnValue({ outcome: "ok", value: nothingRead });
    const reach = createFoundTreeReach({
      ports: {
        ...command,
        ...portsWithPaths,
        createFoundTreeRecordsSourceFactory: () => () => ({
          read: () => ({ outcome: "ok", value: [] }),
          readAt: () => ({ outcome: "ok", value: { documents: [], unmapped: [] } }),
        }),
        recordsReader: { recordsReadingOf },
      },
      command,
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
      written: [writtenRecord.value],
      removed: [],
    });

    const records = reach.stages.records({
      content,
      recordsAtBase: vi.fn<BaseReads["records"]>(),
    });

    expect({ records, judgedAgainst: recordsReadingOf.mock.calls }).toEqual({
      records: { outcome: "ok", value: nothingRead },
      judgedAgainst: [
        [{ documents: [], content, base: { measured: "yes", documents: [], unmapped: [] } }],
      ],
    });
  });

  it("reads nothing renamed in the found tree, without asking git", () => {
    const defaultRecordsFolder = createRepoPath("hone-records");
    assert(defaultRecordsFolder.outcome === "ok");
    const defaultVersionOneSettingsFile = createRepoPath("disciplines.json");
    assert(defaultVersionOneSettingsFile.outcome === "ok");
    const defaultExceptionsFile = createRepoPath("discipline-exceptions.json");
    assert(defaultExceptionsFile.outcome === "ok");
    const defaultExceptionsFolder = createRepoPath("discipline-exceptions");
    assert(defaultExceptionsFolder.outcome === "ok");
    const portsWithPaths = createPortsAt({
      recordsFolder: defaultRecordsFolder.value,
      versionOneSettingsFile: defaultVersionOneSettingsFile.value,
      exceptionsFile: defaultExceptionsFile.value,
      exceptionsFolder: defaultExceptionsFolder.value,
    });
    const trackedFile = createRepoPath(TRACKED_FILE);
    assert(trackedFile.outcome === "ok");
    const writtenRecord = createRepoPath(RECORD_FILE);
    assert(writtenRecord.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const command = createCommandRequest({
      arguments: [],
      git: createGitListing({ outcome: "ok", value: [trackedFile.value] }),
    });
    const reach = createFoundTreeReach({
      ports: { ...command, ...portsWithPaths },
      command,
      located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
      written: [writtenRecord.value],
      removed: [],
    });

    const renamed = reach.stages.renamed({ renamedSinceBase: vi.fn<BaseReads["renamed"]>() });

    const askedGitForRenames = vi.mocked(command.git.renamedSince).mock.calls;

    expect({ renamed, askedGitForRenames }).toEqual({
      renamed: { measured: "yes", renamed: new Map() },
      askedGitForRenames: [],
    });
  });
});

describe("createVersionOneReads", () => {
  it("looks for the version 1 records at the exceptions file and folder it is handed", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const versionOneSettingsFile = createRepoPath("config/disciplines.json");
    assert(versionOneSettingsFile.outcome === "ok");
    const exceptionsFile = createRepoPath("config/exceptions.json");
    assert(exceptionsFile.outcome === "ok");
    const exceptionsFolder = createRepoPath("config/exceptions");
    assert(exceptionsFolder.outcome === "ok");
    const reads = createVersionOneReads({
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        write: vi.fn<FileTextPort["write"]>(),
      },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      directory: {
        list: vi.fn<DirectoryPort["list"]>().mockReturnValue({ outcome: "ok", value: [] }),
        create: vi.fn<DirectoryPort["create"]>(),
      },
      versionOneSettingsFile: versionOneSettingsFile.value,
      exceptionsFile: exceptionsFile.value,
      exceptionsFolder: exceptionsFolder.value,
    });

    const onDisk = reads.recordsOnDiskOf({ repoRoot: repoRoot.value });

    expect(onDisk).toEqual({
      outcome: "ok",
      value: {
        files: ["config/exceptions.json"],
        folders: ["config/exceptions"],
        root: { kind: "repository" },
      },
    });
  });

  it("reads version 1 with the settings file it is handed", () => {
    const nothingSelected: SelectionReading = {
      selection: { selected: [], uncovered: [], notAdopted: [], notRun: [], editions: [] },
      bindings: [],
      clauseRoots: [],
      excluded: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "optional",
    };
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const versionOneSettingsFile = createRepoPath("config/disciplines.json");
    assert(versionOneSettingsFile.outcome === "ok");
    const exceptionsFile = createRepoPath("config/exceptions.json");
    assert(exceptionsFile.outcome === "ok");
    const exceptionsFolder = createRepoPath("config/exceptions");
    assert(exceptionsFolder.outcome === "ok");
    const fileText = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: SELECTION }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const reads = createVersionOneReads({
      fileText,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      versionOneSettingsFile: versionOneSettingsFile.value,
      exceptionsFile: exceptionsFile.value,
      exceptionsFolder: exceptionsFolder.value,
    });

    const read = reads.versionOneReadOf({
      repoRoot: repoRoot.value,
      recordsOnDisk: { files: [], folders: [], root: { kind: "repository" } },
      selectionRepository: {
        read: vi
          .fn<SelectionRepository["read"]>()
          .mockReturnValue({ outcome: "ok", value: nothingSelected }),
      },
      exceptionRepository: {
        read: vi.fn<ExceptionRepository["read"]>().mockReturnValue({ outcome: "ok", value: [] }),
      },
    });

    assert(read.outcome === "ok");

    expect(fileText.read).toHaveBeenCalledWith({ path: "/repo/config/disciplines.json" });
    expect(read.value.versionOneFiles).toEqual({
      settings: "config/disciplines.json",
      recordsFiles: [],
      recordsFolders: [],
      recordsRoot: { kind: "repository" },
    });
  });
});
