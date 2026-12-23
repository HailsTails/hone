import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { ExceptionRepository } from "../../../application/ports/records/exception-repository.ts";
import type { RecordsOnDisk } from "../../../application/ports/records/version-one-reading.ts";
import type { SelectionRepository } from "../../../application/ports/selection/selection-repository.ts";
import type { PlacedEntry } from "../../../domain/records/discipline-exceptions/exception-entry.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { createMemberClauseIndex } from "../../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { SelectionReading } from "../../../domain/settings/selection/selection.ts";
import { readVersionOne, type VersionOneReadRequest } from "./version-one-reading.ts";

const AUDIT = "walker" as const;

const SELECTION_TEXT = '{ "version": 1, "ruleSets": {}, "clauses": { "CD-15#loops": "eslint" } }';

const createReading = (request: { readonly loops: ClauseAddress }): SelectionReading => ({
  selection: {
    selected: [{ address: request.loops, mechanism: AUDIT, exceptions: "allowed" }],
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
});

const RECORDS_FILE = "discipline-exceptions.json";

const RECORDS_FOLDER = "discipline-exceptions";

const CARVE_OUT_ENTRY = {
  kind: "file-carve-out",
  clause: "CD-15#loops",
  file: "src/a.ts",
  reason: "legacy loop",
} as const;

const createNoRecordsOnDisk = (folder: RepoPath): RecordsOnDisk => ({
  files: [],
  folders: [],
  root: { kind: "folder", folder },
});

const createSingleFileOnDisk = (singleFile: RepoPath): RecordsOnDisk => ({
  files: [singleFile],
  folders: [],
  root: { kind: "repository" },
});

const REPO_ROOT = "/repo";

const createRequest = (request: {
  readonly loops: ClauseAddress;
  readonly entries: readonly PlacedEntry[];
  readonly recordsOnDisk: RecordsOnDisk;
  readonly repoRoot: AbsolutePath;
  readonly versionOneSettingsFile: RepoPath;
}): VersionOneReadRequest => ({
  repoRoot: request.repoRoot,
  versionOneSettingsFile: request.versionOneSettingsFile,
  fileText: {
    read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: SELECTION_TEXT }),
    exists: vi.fn<FileTextPort["exists"]>(),
    write: vi.fn<FileTextPort["write"]>(),
  },
  selectionRepository: {
    read: vi
      .fn<SelectionRepository["read"]>()
      .mockReturnValue({ outcome: "ok", value: createReading({ loops: request.loops }) }),
  },
  exceptionRepository: {
    read: vi
      .fn<ExceptionRepository["read"]>()
      .mockReturnValue({ outcome: "ok", value: request.entries }),
  },
  recordsOnDisk: request.recordsOnDisk,
});

describe("readVersionOne", () => {
  it("hands on the settings file's text and the defaults it states, beside the selection it read", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const versionOneSettingsFile = createRepoPath("disciplines.json");
    assert(versionOneSettingsFile.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const singleFile = createRepoPath(RECORDS_FILE);
    assert(singleFile.outcome === "ok");
    const statingText =
      '{\n\t"version": 1,\n\t"ruleSets": {},\n\t"clauses": { "CD-15#loops": "eslint" },\n\t"reportOutput": "full"\n}';
    const request: VersionOneReadRequest = {
      ...createRequest({
        loops: loops.value,
        versionOneSettingsFile: versionOneSettingsFile.value,
        entries: [],
        recordsOnDisk: createSingleFileOnDisk(singleFile.value),
        repoRoot: repoRoot.value,
      }),
      fileText: {
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: statingText }),
        exists: vi.fn<FileTextPort["exists"]>(),
        write: vi.fn<FileTextPort["write"]>(),
      },
    };

    const clauses = createMemberClauseIndex({
      members: [{ clause: loops.value, choice: { state: "run", mechanism: "eslint" } }],
    });
    const clauseSettings = createMemberClauseIndex({ members: [] });

    const read = readVersionOne(request);

    assert(read.outcome === "ok", "the repository reads");
    expect(read.value.reading).toEqual({
      selection: {
        version: 1,
        ruleSets: [],
        clauses,
        exclude: [],
        eslintConfigRoots: [],
        fileExceptionWhyChains: "required",
        reportOutput: "full",
        assessment: { forfeiture: "this-run" },
        clauseSettings,
        checkEditions: "pinned",
      },
      stated: ["version", "ruleSets", "checks", "reportOutput"],
      layoutText: statingText,
      heads: [],
    });
  });

  it("reads the settings, the records as heads, and the files that hold them, naming the settings file it is handed", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const versionOneSettingsFile = createRepoPath("config/disciplines.json");
    assert(versionOneSettingsFile.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const singleFile = createRepoPath(RECORDS_FILE);
    assert(singleFile.outcome === "ok");
    const request = createRequest({
      loops: loops.value,
      versionOneSettingsFile: versionOneSettingsFile.value,
      entries: [
        {
          place: { layout: "single-file", file: singleFile.value, index: 0 },
          entry: CARVE_OUT_ENTRY,
        },
        {
          place: { layout: "single-file", file: singleFile.value, index: 1 },
          entry: { ...CARVE_OUT_ENTRY, file: "src/b.ts" },
        },
      ],
      recordsOnDisk: createSingleFileOnDisk(singleFile.value),
      repoRoot: repoRoot.value,
    });

    const read = readVersionOne(request);

    assert(read.outcome === "ok", "the repository reads");
    expect(request.fileText.read).toHaveBeenCalledWith({ path: "/repo/config/disciplines.json" });
    expect(read.value.versionOneFiles).toEqual({
      recordsFiles: ["discipline-exceptions.json"],
      recordsFolders: [],
      recordsRoot: { kind: "repository" },
      settings: "config/disciplines.json",
    });
  });

  it("takes the files and folders on disk as the ones to remove, whatever the entries say", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const versionOneSettingsFile = createRepoPath("disciplines.json");
    assert(versionOneSettingsFile.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const built = everyOk({
      entries: [
        RECORDS_FOLDER,
        "discipline-exceptions/file-carve-outs",
        "discipline-exceptions/file-carve-outs/cd-15.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [folder, carveOutsFolder, carveOuts] = built.value;
    const request = createRequest({
      loops: loops.value,
      versionOneSettingsFile: versionOneSettingsFile.value,
      entries: [{ place: { layout: "split", file: carveOuts, index: 0 }, entry: CARVE_OUT_ENTRY }],
      recordsOnDisk: {
        files: [carveOuts],
        folders: [folder, carveOutsFolder],
        root: { kind: "folder", folder },
      },
      repoRoot: repoRoot.value,
    });

    const read = readVersionOne(request);

    assert(read.outcome === "ok", "the repository reads");
    expect(read.value.versionOneFiles).toEqual({
      recordsFiles: ["discipline-exceptions/file-carve-outs/cd-15.json"],
      recordsFolders: ["discipline-exceptions", "discipline-exceptions/file-carve-outs"],
      recordsRoot: { kind: "folder", folder: "discipline-exceptions" },
      settings: "disciplines.json",
    });
  });

  it("removes a records file that lists no entries, since the files come from disk", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const versionOneSettingsFile = createRepoPath("disciplines.json");
    assert(versionOneSettingsFile.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const singleFile = createRepoPath(RECORDS_FILE);
    assert(singleFile.outcome === "ok");
    const request = createRequest({
      loops: loops.value,
      versionOneSettingsFile: versionOneSettingsFile.value,
      entries: [],
      recordsOnDisk: createSingleFileOnDisk(singleFile.value),
      repoRoot: repoRoot.value,
    });

    const read = readVersionOne(request);

    assert(read.outcome === "ok", "the repository reads");
    expect(read.value.versionOneFiles).toEqual({
      recordsFiles: ["discipline-exceptions.json"],
      recordsFolders: [],
      recordsRoot: { kind: "repository" },
      settings: "disciplines.json",
    });
  });

  it("refuses records that do not parse, naming them", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const versionOneSettingsFile = createRepoPath("disciplines.json");
    assert(versionOneSettingsFile.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const built = everyOk({
      entries: [RECORDS_FILE, RECORDS_FOLDER] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [singleFile, folder] = built.value;
    const invalid: PlacedEntry = {
      place: { layout: "single-file", file: singleFile, index: 0 },
      entry: { kind: "file-carve-out", clause: "CD-15#unknown", file: "src/a.ts" },
    };
    const request = createRequest({
      loops: loops.value,
      versionOneSettingsFile: versionOneSettingsFile.value,
      entries: [invalid],
      recordsOnDisk: createNoRecordsOnDisk(folder),
      repoRoot: repoRoot.value,
    });

    const read = readVersionOne(request);

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "records-refused",
        refusal: {
          kind: "invalid-records",
          invalid: [
            {
              place: { layout: "single-file", file: "discipline-exceptions.json", index: 0 },
              problem: {
                kind: "clause-not-selected",
                clause: { ruleSet: "hone", discipline: "CD-15", clause: "unknown" },
              },
            },
          ],
        },
      },
    });
  });

  it("fails with the load failure when the settings file cannot be read", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const versionOneSettingsFile = createRepoPath("disciplines.json");
    assert(versionOneSettingsFile.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const folder = createRepoPath(RECORDS_FOLDER);
    assert(folder.outcome === "ok");
    const request = createRequest({
      loops: loops.value,
      versionOneSettingsFile: versionOneSettingsFile.value,
      entries: [],
      recordsOnDisk: createNoRecordsOnDisk(folder.value),
      repoRoot: repoRoot.value,
    });
    vi.mocked(request.fileText.read)
      .mockReset()
      .mockReturnValue({
        outcome: "failed",
        error: {
          kind: "unreadable",
          path: "/repo/disciplines.json",
          detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
        },
      });

    const read = readVersionOne(request);

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "version-one-unreadable",
        failure: {
          kind: "file-unreadable",
          path: "/repo/disciplines.json",
          detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
        },
      },
    });
  });
});
