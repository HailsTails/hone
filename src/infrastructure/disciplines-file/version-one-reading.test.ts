import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import type { ExceptionRepository } from "../../application/ports/records/exception-repository.ts";
import type { RecordsOnDisk } from "../../application/ports/records/version-one-reading.ts";
import type { SelectionRepository } from "../../application/ports/selection/selection-repository.ts";
import type { PlacedEntry } from "../../domain/records/discipline-exceptions/exception-entry.ts";
import { absoluteRootOf } from "../../domain/repository/absolute-root-of.ts";
import { repoPathOf } from "../../domain/repository/repo-path-of.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { clauseIdOf } from "../../domain/rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../domain/rule-set/discipline-id-of.ts";
import type { SelectionReading } from "../../domain/settings/selection/selection.ts";
import { createPathPort } from "../node/path-port.ts";
import { readVersionOne, type VersionOneReadRequest } from "./version-one-reading.ts";

const LOOPS = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-15"),
  clause: clauseIdOf("loops"),
};

const AUDIT = "walker" as const;

const SELECTION_TEXT = '{ "version": 1, "ruleSets": {}, "clauses": { "CD-15#loops": "eslint" } }';

const READING: SelectionReading = {
  selection: {
    selected: [{ address: LOOPS, mechanism: AUDIT, exceptions: "allowed" }],
    uncovered: [],
    notAdopted: [],
    notRun: [],
    editions: [],
  },
  bindings: [],
  clauseRoots: [],
  excluded: [],
  eslintConfigRoots: [],
  fileExceptionWhyChains: "optional",
};

const SINGLE_FILE = repoPathOf("discipline-exceptions.json");

const CARVE_OUT_ENTRY = {
  kind: "file-carve-out",
  clause: "CD-15#loops",
  file: "src/a.ts",
  reason: "legacy loop",
} as const;

const SINGLE_FILE_ENTRIES: readonly PlacedEntry[] = [
  { place: { layout: "single-file", file: SINGLE_FILE, index: 0 }, entry: CARVE_OUT_ENTRY },
  {
    place: { layout: "single-file", file: SINGLE_FILE, index: 1 },
    entry: { ...CARVE_OUT_ENTRY, file: "src/b.ts" },
  },
];

const SPLIT_ENTRIES: readonly PlacedEntry[] = [
  {
    place: {
      layout: "split",
      file: repoPathOf("discipline-exceptions/file-carve-outs/cd-15.json"),
      index: 0,
    },
    entry: CARVE_OUT_ENTRY,
  },
];

const NO_RECORDS_ON_DISK: RecordsOnDisk = {
  files: [],
  folders: [],
  root: { kind: "folder", folder: repoPathOf("discipline-exceptions") },
};

const SINGLE_FILE_ON_DISK: RecordsOnDisk = {
  files: [SINGLE_FILE],
  folders: [],
  root: { kind: "repository" },
};

const SPLIT_ON_DISK: RecordsOnDisk = {
  files: [repoPathOf("discipline-exceptions/file-carve-outs/cd-15.json")],
  folders: [
    repoPathOf("discipline-exceptions"),
    repoPathOf("discipline-exceptions/file-carve-outs"),
  ],
  root: { kind: "folder", folder: repoPathOf("discipline-exceptions") },
};

const SETTINGS_FILE = "disciplines.json";

const NOTHING_HELD = {
  entries: [],
  reading: READING,
  selectionText: SELECTION_TEXT,
  recordsOnDisk: NO_RECORDS_ON_DISK,
};

const createReadRequest = (held: {
  readonly entries: readonly PlacedEntry[];
  readonly reading: SelectionReading;
  readonly selectionText: string;
  readonly recordsOnDisk: RecordsOnDisk;
  readonly settingsFile: RepoPath;
}): VersionOneReadRequest => ({
  repoRoot: absoluteRootOf("/repo"),
  settingsFile: held.settingsFile,
  fileText: {
    read: vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: held.selectionText }),
    exists: vi.fn<FileTextPort["exists"]>(),
    write: vi.fn<FileTextPort["write"]>(),
  },
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
  selectionRepository: {
    read: vi
      .fn<SelectionRepository["read"]>()
      .mockReturnValue({ outcome: "ok", value: held.reading }),
  },
  exceptionRepository: {
    read: vi
      .fn<ExceptionRepository["read"]>()
      .mockReturnValue({ outcome: "ok", value: held.entries }),
  },
  recordsOnDisk: held.recordsOnDisk,
});

describe("readVersionOne", () => {
  it("reads the settings, the records as heads, and the files that hold them, naming the settings file it is handed", () => {
    const settingsFile = createRepoPath("config/disciplines.json");
    assert(settingsFile.outcome === "ok");
    const read = readVersionOne(
      createReadRequest({
        ...NOTHING_HELD,
        settingsFile: settingsFile.value,
        entries: SINGLE_FILE_ENTRIES,
        recordsOnDisk: SINGLE_FILE_ON_DISK,
      }),
    );
    assert(read.outcome === "ok", "the repository reads");
    expect(read.value.versionOneFiles).toEqual({
      recordsFiles: ["discipline-exceptions.json"],
      recordsFolders: [],
      recordsRoot: { kind: "repository" },
      settings: "config/disciplines.json",
    });
  });

  it("takes the files and folders on disk as the ones to remove, whatever the entries say", () => {
    const settingsFile = createRepoPath(SETTINGS_FILE);
    assert(settingsFile.outcome === "ok");
    const read = readVersionOne(
      createReadRequest({
        ...NOTHING_HELD,
        settingsFile: settingsFile.value,
        entries: SPLIT_ENTRIES,
        recordsOnDisk: SPLIT_ON_DISK,
      }),
    );
    assert(read.outcome === "ok", "the repository reads");
    expect(read.value.versionOneFiles).toEqual({
      recordsFiles: ["discipline-exceptions/file-carve-outs/cd-15.json"],
      recordsFolders: ["discipline-exceptions", "discipline-exceptions/file-carve-outs"],
      recordsRoot: { kind: "folder", folder: "discipline-exceptions" },
      settings: "disciplines.json",
    });
  });

  it("removes a records file that lists no entries, since the files come from disk", () => {
    const settingsFile = createRepoPath(SETTINGS_FILE);
    assert(settingsFile.outcome === "ok");
    const read = readVersionOne(
      createReadRequest({
        ...NOTHING_HELD,
        settingsFile: settingsFile.value,
        entries: [],
        recordsOnDisk: SINGLE_FILE_ON_DISK,
      }),
    );
    assert(read.outcome === "ok", "the repository reads");
    expect(read.value.versionOneFiles).toEqual({
      recordsFiles: ["discipline-exceptions.json"],
      recordsFolders: [],
      recordsRoot: { kind: "repository" },
      settings: "disciplines.json",
    });
  });

  it("refuses records that do not parse, naming them", () => {
    const settingsFile = createRepoPath(SETTINGS_FILE);
    assert(settingsFile.outcome === "ok");
    const invalid: PlacedEntry = {
      place: { layout: "single-file", file: SINGLE_FILE, index: 0 },
      entry: { kind: "file-carve-out", clause: "CD-15#unknown", file: "src/a.ts" },
    };

    const versionOne = readVersionOne(
      createReadRequest({
        ...NOTHING_HELD,
        settingsFile: settingsFile.value,
        entries: [invalid],
      }),
    );

    expect(versionOne).toMatchObject({
      outcome: "failed",
      error: { kind: "records-refused", refusal: { kind: "invalid-records" } },
    });
  });

  it("fails with the load failure when the settings file cannot be read", () => {
    const settingsFile = createRepoPath(SETTINGS_FILE);
    assert(settingsFile.outcome === "ok");
    const request = createReadRequest({ ...NOTHING_HELD, settingsFile: settingsFile.value });
    vi.mocked(request.fileText.read)
      .mockReset()
      .mockReturnValue({
        outcome: "failed",
        error: { kind: "unreadable", path: "/repo/disciplines.json", detail: "ENOENT" },
      });

    const versionOne = readVersionOne(request);

    expect(versionOne).toMatchObject({
      outcome: "failed",
      error: { kind: "version-one-unreadable", failure: { kind: "file-unreadable" } },
    });
  });
});
