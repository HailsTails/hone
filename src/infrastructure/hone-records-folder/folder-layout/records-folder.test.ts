import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { GitPort, GitTreePort } from "../../../application/ports/git-port.ts";
import type { RecordsFolderPorts } from "../../../application/ports/records/records-source-of.ts";
import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { createRecordsFolder } from "./records-folder.ts";

const REPO = absoluteRootOf("/repo");

const DEBT_TEXT =
  '{ "version": 2, "records": [{ "answers": "claimed-type", "file": "src/a.ts" }] }';

const portsWith = (request: {
  readonly exists: FileTextPort["exists"];
  readonly read: FileTextPort["read"];
  readonly list: DirectoryPort["list"];
  readonly pathsAt: GitTreePort["pathsAt"];
  readonly textInBase: GitPort["textInBase"];
}): RecordsFolderPorts => ({
  fileText: { exists: request.exists, read: request.read },
  directory: { list: request.list },
  git: { textInBase: request.textInBase },
  gitTree: { pathsAt: request.pathsAt },
});

const UNUSED_BASE = {
  pathsAt: vi.fn<GitTreePort["pathsAt"]>(),
  textInBase: vi.fn<GitPort["textInBase"]>(),
};

const RECORDS_FOLDER = "hone-records";

const HANDED_FOLDER = "config/records";

const A_TS = "src/a.ts";

const CLAIMED_TYPE_JSON = "hone-records/debt/claimed-type.json";

const CONSOLE_OUTPUT_JSON = "hone-records/acme/debt/console-output.json";

const README_MD = "hone-records/README.md";

describe("createRecordsFolder, read", () => {
  it("reads the records files under the records folder it is handed", () => {
    const recordsFolder = createRepoPath(HANDED_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: DEBT_TEXT });
    const list = vi
      .fn<DirectoryPort["list"]>()
      .mockReturnValueOnce({ outcome: "ok", value: [{ name: "debt", kind: "directory" }] })
      .mockReturnValueOnce({ outcome: "ok", value: [{ name: "claimed-type.json", kind: "file" }] });
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");
    const folder = createRecordsFolder({
      ...portsWith({ exists, read, list, ...UNUSED_BASE }),
      repoRoot: REPO,
      recordsFolder: recordsFolder.value,
    });

    const reading = folder.read();

    expect({
      reading,
      looked: exists.mock.calls,
      listed: list.mock.calls,
      readFrom: read.mock.calls,
    }).toEqual({
      reading: {
        outcome: "ok",
        value: [
          {
            file: "config/records/debt/claimed-type.json",
            document: { version: 2, records: [{ answers: "claimed-type", file: "src/a.ts" }] },
          },
        ],
      },
      looked: [[{ path: "/repo/config/records" }]],
      listed: [[{ path: "/repo/config/records" }], [{ path: "/repo/config/records/debt" }]],
      readFrom: [[{ path: "/repo/config/records/debt/claimed-type.json" }]],
    });
  });

  it("reads no documents when the repository has no records folder", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const folder = createRecordsFolder({
      ...portsWith({
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
        read: vi.fn<FileTextPort["read"]>(),
        list: vi.fn<DirectoryPort["list"]>(),
        ...UNUSED_BASE,
      }),
      repoRoot: REPO,
      recordsFolder: recordsFolder.value,
    });
    const reading = folder.read();

    expect(reading).toEqual({ outcome: "ok", value: [] });
  });

  it("reads each records file under its repository path, in path order, as the JSON it holds", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const dependenciesText = '{ "version": 2, "records": [] }';
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: DEBT_TEXT })
      .mockReturnValueOnce({ outcome: "ok", value: dependenciesText });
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
      ...portsWith({
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read,
        list,
        ...UNUSED_BASE,
      }),
      repoRoot: REPO,
      recordsFolder: recordsFolder.value,
    });
    expect({ read: folder.read(), listed: list.mock.calls, readFrom: read.mock.calls }).toEqual({
      read: {
        outcome: "ok",
        value: [
          {
            file: "hone-records/debt/claimed-type.json",
            document: { version: 2, records: [{ answers: "claimed-type", file: "src/a.ts" }] },
          },
          { file: "hone-records/dependency-records.json", document: { version: 2, records: [] } },
        ],
      },
      listed: [[{ path: "/repo/hone-records" }], [{ path: "/repo/hone-records/debt" }]],
      readFrom: [
        [{ path: "/repo/hone-records/debt/claimed-type.json" }],
        [{ path: "/repo/hone-records/dependency-records.json" }],
      ],
    });
  });

  it("reads a team's records files inside its rule set's folder, listing its kind folders", () => {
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
      ...portsWith({
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read,
        list,
        ...UNUSED_BASE,
      }),
      repoRoot: REPO,
      recordsFolder: recordsFolder.value,
    });
    expect({ read: folder.read(), listed: list.mock.calls }).toEqual({
      read: {
        outcome: "ok",
        value: [
          {
            file: "hone-records/acme/debt/console-output.json",
            document: { version: 2, records: [{ answers: "claimed-type", file: "src/a.ts" }] },
          },
        ],
      },
      listed: [
        [{ path: "/repo/hone-records" }],
        [{ path: "/repo/hone-records/acme" }],
        [{ path: "/repo/hone-records/acme/debt" }],
      ],
    });
  });

  it("fails naming a file in a team's rule set folder, which holds only kind folders", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const folder = createRecordsFolder({
      ...portsWith({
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
      repoRoot: REPO,
      recordsFolder: recordsFolder.value,
    });
    const reading = folder.read();

    expect(reading).toEqual({
      outcome: "failed",
      error: { kind: "not-a-records-file", file: "hone-records/acme/dependency-records.json" },
    });
  });

  it("fails naming a file in the records folder that is not a records file", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const folder = createRecordsFolder({
      ...portsWith({
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read: vi.fn<FileTextPort["read"]>(),
        list: vi
          .fn<DirectoryPort["list"]>()
          .mockReturnValueOnce({ outcome: "ok", value: [{ name: "notes.md", kind: "file" }] }),
        ...UNUSED_BASE,
      }),
      repoRoot: REPO,
      recordsFolder: recordsFolder.value,
    });
    const reading = folder.read();

    expect(reading).toEqual({
      outcome: "failed",
      error: { kind: "not-a-records-file", file: "hone-records/notes.md" },
    });
  });

  it("fails naming a folder inside a kind folder, which holds only records files", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const folder = createRecordsFolder({
      ...portsWith({
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read: vi.fn<FileTextPort["read"]>(),
        list: vi
          .fn<DirectoryPort["list"]>()
          .mockReturnValueOnce({ outcome: "ok", value: [{ name: "debt", kind: "directory" }] })
          .mockReturnValueOnce({ outcome: "ok", value: [{ name: "team", kind: "directory" }] }),
        ...UNUSED_BASE,
      }),
      repoRoot: REPO,
      recordsFolder: recordsFolder.value,
    });
    const reading = folder.read();

    expect(reading).toEqual({
      outcome: "failed",
      error: { kind: "not-a-records-file", file: "hone-records/debt/team" },
    });
  });

  it("fails naming an entry on disk whose name is no repository path, without throwing", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const folder = createRecordsFolder({
      ...portsWith({
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read: vi.fn<FileTextPort["read"]>(),
        list: vi
          .fn<DirectoryPort["list"]>()
          .mockReturnValueOnce({ outcome: "ok", value: [{ name: "..", kind: "file" }] }),
        ...UNUSED_BASE,
      }),
      repoRoot: REPO,
      recordsFolder: recordsFolder.value,
    });
    const reading = folder.read();

    expect(reading).toEqual({
      outcome: "failed",
      error: { kind: "not-a-records-name", folder: "hone-records", name: ".." },
    });
  });

  it("fails naming a folder it cannot list", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const folder = createRecordsFolder({
      ...portsWith({
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read: vi.fn<FileTextPort["read"]>(),
        list: vi.fn<DirectoryPort["list"]>().mockReturnValueOnce({
          outcome: "failed",
          error: {
            kind: "directory-unreadable",
            path: absoluteRootOf("/repo/hone-records"),
            detail: "EACCES",
          },
        }),
        ...UNUSED_BASE,
      }),
      repoRoot: REPO,
      recordsFolder: recordsFolder.value,
    });
    const reading = folder.read();

    expect(reading).toEqual({
      outcome: "failed",
      error: { kind: "records-folder-unreadable", folder: "hone-records", detail: "EACCES" },
    });
  });

  it("fails naming a records file it cannot read", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const folder = createRecordsFolder({
      ...portsWith({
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
      repoRoot: REPO,
      recordsFolder: recordsFolder.value,
    });
    const reading = folder.read();

    expect(reading).toEqual({
      outcome: "failed",
      error: {
        kind: "records-file-unreadable",
        file: "hone-records/dependency-records.json",
        detail: "EACCES",
      },
    });
  });

  it("fails naming a records file that is not JSON", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const folder = createRecordsFolder({
      ...portsWith({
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
      repoRoot: REPO,
      recordsFolder: recordsFolder.value,
    });
    const reading = folder.read();

    expect(reading).toEqual({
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
  it("reads the records files the base revision holds, a team's included, and nothing else it holds", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const paths = everyOk({
      entries: [A_TS, CLAIMED_TYPE_JSON, CONSOLE_OUTPUT_JSON, README_MD] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [aTs, claimedTypeJson, consoleOutputJson, readmeMd] = paths.value;

    const pathsAt = vi.fn<GitTreePort["pathsAt"]>().mockReturnValue({
      outcome: "ok",
      value: [aTs, claimedTypeJson, consoleOutputJson, readmeMd],
    });
    const textInBase = vi
      .fn<GitPort["textInBase"]>()
      .mockReturnValue({ outcome: "ok", value: { presence: "present-in-base", text: DEBT_TEXT } });
    const folder = createRecordsFolder({
      ...portsWith({
        exists: vi.fn<FileTextPort["exists"]>(),
        read: vi.fn<FileTextPort["read"]>(),
        list: vi.fn<DirectoryPort["list"]>(),
        pathsAt,
        textInBase,
      }),
      repoRoot: REPO,
      recordsFolder: recordsFolder.value,
    });
    expect({
      read: folder.readAt({ revision: "origin/main" }),
      asked: textInBase.mock.calls,
    }).toEqual({
      read: {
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
      },
      asked: [
        [
          {
            repoRoot: REPO,
            baseRevision: "origin/main",
            file: "hone-records/acme/debt/console-output.json",
          },
        ],
        [
          {
            repoRoot: REPO,
            baseRevision: "origin/main",
            file: "hone-records/debt/claimed-type.json",
          },
        ],
      ],
    });
  });

  it("reads only the base records files under the records folder it is handed", () => {
    const paths = everyOk({
      entries: [HANDED_FOLDER, "config/records/debt/claimed-type.json", CLAIMED_TYPE_JSON] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, handedDebtJson, claimedTypeJson] = paths.value;
    const pathsAt = vi
      .fn<GitTreePort["pathsAt"]>()
      .mockReturnValue({ outcome: "ok", value: [handedDebtJson, claimedTypeJson] });
    const textInBase = vi
      .fn<GitPort["textInBase"]>()
      .mockReturnValue({ outcome: "ok", value: { presence: "present-in-base", text: DEBT_TEXT } });
    const folder = createRecordsFolder({
      ...portsWith({
        exists: vi.fn<FileTextPort["exists"]>(),
        read: vi.fn<FileTextPort["read"]>(),
        list: vi.fn<DirectoryPort["list"]>(),
        pathsAt,
        textInBase,
      }),
      repoRoot: REPO,
      recordsFolder,
    });

    const reading = folder.readAt({ revision: "origin/main" });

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

  it("fails with git's failure when the base revision cannot be listed", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const folder = createRecordsFolder({
      ...portsWith({
        exists: vi.fn<FileTextPort["exists"]>(),
        read: vi.fn<FileTextPort["read"]>(),
        list: vi.fn<DirectoryPort["list"]>(),
        pathsAt: vi.fn<GitTreePort["pathsAt"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "git-failed", command: "git ls-tree", detail: "bad revision" },
        }),
        textInBase: vi.fn<GitPort["textInBase"]>(),
      }),
      repoRoot: REPO,
      recordsFolder: recordsFolder.value,
    });

    const at = folder.readAt({ revision: "nowhere" });

    expect(at).toEqual({
      outcome: "failed",
      error: { kind: "git-failed", command: "git ls-tree", detail: "bad revision" },
    });
  });

  it("fails naming a base records file that is not JSON", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const dependencyRecordsJson = createRepoPath("hone-records/dependency-records.json");
    assert(dependencyRecordsJson.outcome === "ok");

    const folder = createRecordsFolder({
      ...portsWith({
        exists: vi.fn<FileTextPort["exists"]>(),
        read: vi.fn<FileTextPort["read"]>(),
        list: vi.fn<DirectoryPort["list"]>(),
        pathsAt: vi.fn<GitTreePort["pathsAt"]>().mockReturnValue({
          outcome: "ok",
          value: [dependencyRecordsJson.value],
        }),
        textInBase: vi
          .fn<GitPort["textInBase"]>()
          .mockReturnValue({ outcome: "ok", value: { presence: "present-in-base", text: "[" } }),
      }),
      repoRoot: REPO,
      recordsFolder: recordsFolder.value,
    });

    const at = folder.readAt({ revision: "origin/main" });

    expect(at).toEqual({
      outcome: "failed",
      error: {
        kind: "records-file-not-json",
        file: "hone-records/dependency-records.json",
        detail: expect.any(String),
      },
    });
  });
});
