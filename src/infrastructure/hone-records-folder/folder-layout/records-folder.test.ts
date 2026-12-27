import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { GitPort, GitTreePort } from "../../../application/ports/git-port.ts";
import type { RecordsReader } from "../../../application/ports/records/records-reader.ts";
import type { RecordsFolderPorts } from "../../../application/ports/records/records-source-of.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createCommit } from "../../../domain/repository/commit.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import { createPathPort } from "../../node/path-port.ts";
import { createRecordsFolder } from "./records-folder.ts";

const REPO = "/repo";

const RECORDS_FOLDER = "hone-records";

const DEBT_TEXT =
  '{ "version": 2, "records": [{ "answers": "claimed-type", "file": "src/a.ts" }] }';

const createRecordsFolderPorts = (request: {
  readonly exists: FileTextPort["exists"];
  readonly read: FileTextPort["read"];
  readonly list: DirectoryPort["list"];
  readonly pathsAt: GitTreePort["pathsAt"];
  readonly textInBase: GitPort["textInBase"];
}): RecordsFolderPorts & { readonly recordsReader: RecordsReader } => ({
  fileText: { exists: request.exists, read: request.read },
  directory: { list: request.list },
  git: { textInBase: request.textInBase },
  gitTree: { pathsAt: request.pathsAt },
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
  recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
});

const UNUSED_BASE = {
  pathsAt: vi.fn<GitTreePort["pathsAt"]>(),
  textInBase: vi.fn<GitPort["textInBase"]>(),
};

describe("createRecordsFolder, read", () => {
  it("reads no documents when the repository has no records folder", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const folder = createRecordsFolder({
      ...createRecordsFolderPorts({
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
        read: vi.fn<FileTextPort["read"]>(),
        list: vi.fn<DirectoryPort["list"]>(),
        ...UNUSED_BASE,
      }),
      repoRoot: repo.value,
      recordsFolder: recordsFolder.value,
    });

    const records = folder.read();

    expect(records).toEqual({
      outcome: "ok",
      value: {
        documents: [],
        mapDocumentsToReading: expect.any(Function),
        mapEditToWritten: expect.any(Function),
      },
    });
  });

  it("reads the records files under the records folder it is handed", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: DEBT_TEXT });
    const list = vi
      .fn<DirectoryPort["list"]>()
      .mockReturnValueOnce({ outcome: "ok", value: [{ name: "debt", kind: "directory" }] })
      .mockReturnValueOnce({ outcome: "ok", value: [{ name: "claimed-type.json", kind: "file" }] });
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");
    const folder = createRecordsFolder({
      ...createRecordsFolderPorts({ exists, read, list, ...UNUSED_BASE }),
      repoRoot: repo.value,
      recordsFolder: recordsFolder.value,
    });

    const reading = folder.read();
    assert(reading.outcome === "ok");
    const written = reading.value.mapEditToWritten({
      edit: { write: reading.value.documents, remove: [], removed: [] },
    });

    expect({
      documents: reading.value.documents,
      written,
      looked: exists.mock.calls,
      listed: list.mock.calls,
      readFrom: read.mock.calls,
    }).toEqual({
      documents: [
        {
          file: "config/records/debt/claimed-type.json",
          entries: [
            { kind: "read", place: { file: "config/records/debt/claimed-type.json", index: 0 } },
          ],
        },
      ],
      written: {
        outcome: "ok",
        value: {
          write: [
            {
              file: "config/records/debt/claimed-type.json",
              document: { version: 2, records: [{ answers: "claimed-type", file: "src/a.ts" }] },
            },
          ],
          remove: [],
        },
      },
      looked: [[{ path: "/repo/config/records" }]],
      listed: [[{ path: "/repo/config/records" }], [{ path: "/repo/config/records/debt" }]],
      readFrom: [[{ path: "/repo/config/records/debt/claimed-type.json" }]],
    });
  });

  it("reads each records file under its repository path, in path order", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: DEBT_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: '{ "version": 2, "records": [] }' });
    const list = vi
      .fn<DirectoryPort["list"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: [
          { name: "debt", kind: "directory" },
          { name: "dependency-records.json", kind: "file" },
        ],
      })
      .mockReturnValueOnce({ outcome: "ok", value: [{ name: "claimed-type.json", kind: "file" }] });
    const folder = createRecordsFolder({
      ...createRecordsFolderPorts({
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read,
        list,
        ...UNUSED_BASE,
      }),
      repoRoot: repo.value,
      recordsFolder: recordsFolder.value,
    });

    const held = folder.read();
    assert(held.outcome === "ok");
    const listed = list.mock.calls;
    const readFrom = read.mock.calls;

    expect({ documents: held.value.documents, listed, readFrom }).toEqual({
      documents: [
        {
          file: "hone-records/debt/claimed-type.json",
          entries: [
            { kind: "read", place: { file: "hone-records/debt/claimed-type.json", index: 0 } },
          ],
        },
        { file: "hone-records/dependency-records.json", entries: [] },
      ],
      listed: [[{ path: "/repo/hone-records" }], [{ path: "/repo/hone-records/debt" }]],
      readFrom: [
        [{ path: "/repo/hone-records/debt/claimed-type.json" }],
        [{ path: "/repo/hone-records/dependency-records.json" }],
      ],
    });
  });

  it("holds each records file as the JSON it holds, writing an unchanged document back as it was", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: DEBT_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: '{ "version": 2, "records": [] }' });
    const list = vi
      .fn<DirectoryPort["list"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: [
          { name: "debt", kind: "directory" },
          { name: "dependency-records.json", kind: "file" },
        ],
      })
      .mockReturnValueOnce({ outcome: "ok", value: [{ name: "claimed-type.json", kind: "file" }] });
    const folder = createRecordsFolder({
      ...createRecordsFolderPorts({
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read,
        list,
        ...UNUSED_BASE,
      }),
      repoRoot: repo.value,
      recordsFolder: recordsFolder.value,
    });
    const held = folder.read();
    assert(held.outcome === "ok");

    const written = held.value.mapEditToWritten({
      edit: { write: held.value.documents, remove: [], removed: [] },
    });

    expect(written).toEqual({
      outcome: "ok",
      value: {
        write: [
          {
            file: "hone-records/debt/claimed-type.json",
            document: { version: 2, records: [{ answers: "claimed-type", file: "src/a.ts" }] },
          },
          { file: "hone-records/dependency-records.json", document: { version: 2, records: [] } },
        ],
        remove: [],
      },
    });
  });

  it("reads a team's records files inside its rule set's folder, listing its kind folders", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const list = vi
      .fn<DirectoryPort["list"]>()
      .mockReturnValueOnce({ outcome: "ok", value: [{ name: "acme", kind: "directory" }] })
      .mockReturnValueOnce({ outcome: "ok", value: [{ name: "debt", kind: "directory" }] })
      .mockReturnValueOnce({
        outcome: "ok",
        value: [{ name: "console-output.json", kind: "file" }],
      });
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: DEBT_TEXT });
    const folder = createRecordsFolder({
      ...createRecordsFolderPorts({
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read,
        list,
        ...UNUSED_BASE,
      }),
      repoRoot: repo.value,
      recordsFolder: recordsFolder.value,
    });

    const held = folder.read();
    assert(held.outcome === "ok");
    const written = held.value.mapEditToWritten({
      edit: { write: held.value.documents, remove: [], removed: [] },
    });

    expect({ documents: held.value.documents, written, listed: list.mock.calls }).toEqual({
      documents: [
        {
          file: "hone-records/acme/debt/console-output.json",
          entries: [
            {
              kind: "read",
              place: { file: "hone-records/acme/debt/console-output.json", index: 0 },
            },
          ],
        },
      ],
      written: {
        outcome: "ok",
        value: {
          write: [
            {
              file: "hone-records/acme/debt/console-output.json",
              document: { version: 2, records: [{ answers: "claimed-type", file: "src/a.ts" }] },
            },
          ],
          remove: [],
        },
      },
      listed: [
        [{ path: "/repo/hone-records" }],
        [{ path: "/repo/hone-records/acme" }],
        [{ path: "/repo/hone-records/acme/debt" }],
      ],
    });
  });

  it("fails naming a file in a team's rule set folder, which holds only kind folders", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const folder = createRecordsFolder({
      ...createRecordsFolderPorts({
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read: vi.fn<FileTextPort["read"]>(),
        list: vi
          .fn<DirectoryPort["list"]>()
          .mockReturnValueOnce({ outcome: "ok", value: [{ name: "acme", kind: "directory" }] })
          .mockReturnValueOnce({
            outcome: "ok",
            value: [{ name: "dependency-records.json", kind: "file" }],
          }),
        ...UNUSED_BASE,
      }),
      repoRoot: repo.value,
      recordsFolder: recordsFolder.value,
    });

    const records = folder.read();

    expect(records).toEqual({
      outcome: "failed",
      error: { kind: "not-a-records-file", file: "hone-records/acme/dependency-records.json" },
    });
  });

  it("fails naming a file in the records folder that is not a records file", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const folder = createRecordsFolder({
      ...createRecordsFolderPorts({
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read: vi.fn<FileTextPort["read"]>(),
        list: vi
          .fn<DirectoryPort["list"]>()
          .mockReturnValueOnce({ outcome: "ok", value: [{ name: "notes.md", kind: "file" }] }),
        ...UNUSED_BASE,
      }),
      repoRoot: repo.value,
      recordsFolder: recordsFolder.value,
    });

    const records = folder.read();

    expect(records).toEqual({
      outcome: "failed",
      error: { kind: "not-a-records-file", file: "hone-records/notes.md" },
    });
  });

  it("fails naming a folder inside a kind folder, which holds only records files", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const folder = createRecordsFolder({
      ...createRecordsFolderPorts({
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read: vi.fn<FileTextPort["read"]>(),
        list: vi
          .fn<DirectoryPort["list"]>()
          .mockReturnValueOnce({ outcome: "ok", value: [{ name: "debt", kind: "directory" }] })
          .mockReturnValueOnce({ outcome: "ok", value: [{ name: "team", kind: "directory" }] }),
        ...UNUSED_BASE,
      }),
      repoRoot: repo.value,
      recordsFolder: recordsFolder.value,
    });

    const records = folder.read();

    expect(records).toEqual({
      outcome: "failed",
      error: { kind: "not-a-records-file", file: "hone-records/debt/team" },
    });
  });

  it("fails naming an entry on disk whose name is no repository path, without throwing", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const folder = createRecordsFolder({
      ...createRecordsFolderPorts({
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read: vi.fn<FileTextPort["read"]>(),
        list: vi
          .fn<DirectoryPort["list"]>()
          .mockReturnValueOnce({ outcome: "ok", value: [{ name: "..", kind: "file" }] }),
        ...UNUSED_BASE,
      }),
      repoRoot: repo.value,
      recordsFolder: recordsFolder.value,
    });

    const records = folder.read();

    expect(records).toEqual({
      outcome: "failed",
      error: { kind: "not-a-records-name", folder: "hone-records", name: ".." },
    });
  });

  it("fails naming a folder it cannot list", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const records = createAbsoluteRoot("/repo/hone-records");
    assert(records.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const folder = createRecordsFolder({
      ...createRecordsFolderPorts({
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read: vi.fn<FileTextPort["read"]>(),
        list: vi.fn<DirectoryPort["list"]>().mockReturnValueOnce({
          outcome: "failed",
          error: {
            kind: "directory-unreadable",
            path: records.value,
            detail: "EACCES",
          },
        }),
        ...UNUSED_BASE,
      }),
      repoRoot: repo.value,
      recordsFolder: recordsFolder.value,
    });

    const read = folder.read();

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "records-folder-unreadable", folder: "hone-records", detail: "EACCES" },
    });
  });

  it("fails naming a records file it cannot read", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const folder = createRecordsFolder({
      ...createRecordsFolderPorts({
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
          outcome: "failed",
          error: {
            kind: "unreadable",
            path: "/repo/hone-records/dependency-records.json",
            detail: "EACCES",
          },
        }),
        list: vi.fn<DirectoryPort["list"]>().mockReturnValueOnce({
          outcome: "ok",
          value: [{ name: "dependency-records.json", kind: "file" }],
        }),
        ...UNUSED_BASE,
      }),
      repoRoot: repo.value,
      recordsFolder: recordsFolder.value,
    });

    const records = folder.read();

    expect(records).toEqual({
      outcome: "failed",
      error: {
        kind: "records-file-unreadable",
        file: "hone-records/dependency-records.json",
        detail: "EACCES",
      },
    });
  });

  it("fails naming a records file that is not JSON", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const folder = createRecordsFolder({
      ...createRecordsFolderPorts({
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: "{ version: 2" }),
        list: vi.fn<DirectoryPort["list"]>().mockReturnValueOnce({
          outcome: "ok",
          value: [{ name: "dependency-records.json", kind: "file" }],
        }),
        ...UNUSED_BASE,
      }),
      repoRoot: repo.value,
      recordsFolder: recordsFolder.value,
    });

    const records = folder.read();

    expect(records).toEqual({
      outcome: "failed",
      error: {
        kind: "records-file-not-json",
        file: "hone-records/dependency-records.json",
        detail: expect.any(String),
      },
    });
  });
});

describe("createRecordsFolder, readAt", () => {
  it("reads only the base records files under the records folder it is handed", () => {
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const handedDebtJson = createRepoPath("config/records/debt/claimed-type.json");
    assert(handedDebtJson.outcome === "ok");
    const claimedTypeJson = createRepoPath("hone-records/debt/claimed-type.json");
    assert(claimedTypeJson.outcome === "ok");
    const pathsAt = vi
      .fn<GitTreePort["pathsAt"]>()
      .mockReturnValue({ outcome: "ok", value: [handedDebtJson.value, claimedTypeJson.value] });
    const textInBase = vi
      .fn<GitPort["textInBase"]>()
      .mockReturnValue({ outcome: "ok", value: { presence: "present-in-base", text: DEBT_TEXT } });
    const folder = createRecordsFolder({
      ...createRecordsFolderPorts({
        exists: vi.fn<FileTextPort["exists"]>(),
        read: vi.fn<FileTextPort["read"]>(),
        list: vi.fn<DirectoryPort["list"]>(),
        pathsAt,
        textInBase,
      }),
      repoRoot: repo.value,
      recordsFolder: recordsFolder.value,
    });

    const reading = folder.readAt({ commit: commit.value });

    expect(reading).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "config/records/debt/claimed-type.json",
            document: { version: 2, records: [{ answers: "claimed-type", file: "src/a.ts" }] },
          },
        ],
        unmapped: [],
      },
    });
  });

  it("reads the records files the base revision holds, a team's included", () => {
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtJson = createRepoPath("hone-records/debt/claimed-type.json");
    assert(debtJson.outcome === "ok");
    const acmeDebtJson = createRepoPath("hone-records/acme/debt/console-output.json");
    assert(acmeDebtJson.outcome === "ok");
    const pathsAt = vi
      .fn<GitTreePort["pathsAt"]>()
      .mockReturnValue({ outcome: "ok", value: [debtJson.value, acmeDebtJson.value] });
    const textInBase = vi
      .fn<GitPort["textInBase"]>()
      .mockReturnValue({ outcome: "ok", value: { presence: "present-in-base", text: DEBT_TEXT } });
    const folder = createRecordsFolder({
      ...createRecordsFolderPorts({
        exists: vi.fn<FileTextPort["exists"]>(),
        read: vi.fn<FileTextPort["read"]>(),
        list: vi.fn<DirectoryPort["list"]>(),
        pathsAt,
        textInBase,
      }),
      repoRoot: repo.value,
      recordsFolder: recordsFolder.value,
    });

    const documents = folder.readAt({ commit: commit.value });

    expect(documents).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/acme/debt/console-output.json",
            document: { version: 2, records: [{ answers: "claimed-type", file: "src/a.ts" }] },
          },
          {
            file: "hone-records/debt/claimed-type.json",
            document: { version: 2, records: [{ answers: "claimed-type", file: "src/a.ts" }] },
          },
        ],
        unmapped: [],
      },
    });
  });

  it("reads the base records files in code-unit order, so an upper-case file comes before a lower-case one", () => {
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = {
      recordsFolder: RECORDS_FOLDER,
      alphaJson: "hone-records/debt/alpha.json",
      zetaJson: "hone-records/debt/Zeta.json",
    };
    assert(areRepoPaths(paths));
    const { recordsFolder, alphaJson, zetaJson } = paths;
    const folder = createRecordsFolder({
      ...createRecordsFolderPorts({
        exists: vi.fn<FileTextPort["exists"]>(),
        read: vi.fn<FileTextPort["read"]>(),
        list: vi.fn<DirectoryPort["list"]>(),
        pathsAt: vi
          .fn<GitTreePort["pathsAt"]>()
          .mockReturnValue({ outcome: "ok", value: [alphaJson, zetaJson] }),
        textInBase: vi.fn<GitPort["textInBase"]>().mockReturnValue({
          outcome: "ok",
          value: { presence: "present-in-base", text: '{ "version": 2, "records": [] }' },
        }),
      }),
      repoRoot: repo.value,
      recordsFolder,
    });

    const documents = folder.readAt({ commit: commit.value });

    expect(documents).toEqual({
      outcome: "ok",
      value: {
        documents: [
          { file: "hone-records/debt/Zeta.json", document: { version: 2, records: [] } },
          { file: "hone-records/debt/alpha.json", document: { version: 2, records: [] } },
        ],
        unmapped: [],
      },
    });
  });

  it("reads nothing the base revision holds that is not a records file", () => {
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const debtJson = createRepoPath("hone-records/debt/claimed-type.json");
    assert(debtJson.outcome === "ok");
    const readme = createRepoPath("hone-records/README.md");
    assert(readme.outcome === "ok");
    const pathsAt = vi
      .fn<GitTreePort["pathsAt"]>()
      .mockReturnValue({ outcome: "ok", value: [source.value, debtJson.value, readme.value] });
    const textInBase = vi
      .fn<GitPort["textInBase"]>()
      .mockReturnValue({ outcome: "ok", value: { presence: "present-in-base", text: DEBT_TEXT } });
    const folder = createRecordsFolder({
      ...createRecordsFolderPorts({
        exists: vi.fn<FileTextPort["exists"]>(),
        read: vi.fn<FileTextPort["read"]>(),
        list: vi.fn<DirectoryPort["list"]>(),
        pathsAt,
        textInBase,
      }),
      repoRoot: repo.value,
      recordsFolder: recordsFolder.value,
    });

    const documents = folder.readAt({ commit: commit.value });

    expect({ read: documents, asked: textInBase.mock.calls }).toEqual({
      read: {
        outcome: "ok",
        value: {
          documents: [
            {
              file: "hone-records/debt/claimed-type.json",
              document: { version: 2, records: [{ answers: "claimed-type", file: "src/a.ts" }] },
            },
          ],
          unmapped: [],
        },
      },
      asked: [
        [
          {
            repoRoot: repo.value,
            commit: commit.value,
            file: "hone-records/debt/claimed-type.json",
          },
        ],
      ],
    });
  });

  it("fails with git's failure when the base revision cannot be listed", () => {
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const folder = createRecordsFolder({
      ...createRecordsFolderPorts({
        exists: vi.fn<FileTextPort["exists"]>(),
        read: vi.fn<FileTextPort["read"]>(),
        list: vi.fn<DirectoryPort["list"]>(),
        pathsAt: vi.fn<GitTreePort["pathsAt"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "git-failed",
            command: "git ls-tree",
            fault: { kind: "parser-text", parser: "git", text: "bad revision" },
          },
        }),
        textInBase: vi.fn<GitPort["textInBase"]>(),
      }),
      repoRoot: repo.value,
      recordsFolder: recordsFolder.value,
    });

    const exceptions = folder.readAt({ commit: commit.value });

    expect(exceptions).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: "git ls-tree",
        fault: { kind: "parser-text", parser: "git", text: "bad revision" },
      },
    });
  });

  it("fails naming a base records file that is not JSON", () => {
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const dependencyRecords = createRepoPath("hone-records/dependency-records.json");
    assert(dependencyRecords.outcome === "ok");
    const folder = createRecordsFolder({
      ...createRecordsFolderPorts({
        exists: vi.fn<FileTextPort["exists"]>(),
        read: vi.fn<FileTextPort["read"]>(),
        list: vi.fn<DirectoryPort["list"]>(),
        pathsAt: vi.fn<GitTreePort["pathsAt"]>().mockReturnValue({
          outcome: "ok",
          value: [dependencyRecords.value],
        }),
        textInBase: vi
          .fn<GitPort["textInBase"]>()
          .mockReturnValue({ outcome: "ok", value: { presence: "present-in-base", text: "[" } }),
      }),
      repoRoot: repo.value,
      recordsFolder: recordsFolder.value,
    });

    const exceptions = folder.readAt({ commit: commit.value });

    expect(exceptions).toEqual({
      outcome: "failed",
      error: {
        kind: "records-file-not-json",
        file: "hone-records/dependency-records.json",
        detail: expect.any(String),
      },
    });
  });
});
