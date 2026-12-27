import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileRemovalPort } from "../../../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { mapTextToJson } from "../../content-files/parsed-json.ts";
import { createPathPort } from "../../node/path-port.ts";
import { debtWireSchema, recordsDocumentSchema } from "../records-wire.ts";
import { createHeldRecords } from "./held-records.ts";
import { createRecordsStore } from "./records-store.ts";

const REPO_ROOT = "/work/shop";

const DEBT_FILE = "hone-records/debt/claimed-type.json";

const OTHER_FILE = "hone-records/debt/date-used-directly.json";

const OK = { outcome: "ok", value: undefined } as const;

const createPorts = (request: { readonly repoRoot: AbsolutePath }) => {
  const write = vi.fn<FileTextPort["write"]>().mockReturnValue(OK);
  const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue(OK);
  const create = vi.fn<DirectoryPort["create"]>().mockReturnValue(OK);
  const path = createPathPort({ flavour: "posix", workingDirectory: () => "/work" });
  return {
    write,
    remove,
    create,
    ports: {
      fileText: { write },
      removal: { remove },
      directory: { create },
      path,
      repoRoot: request.repoRoot,
    },
  };
};

describe("the store that writes and removes the files of hone-records", () => {
  it("writes each document's text to its file, in a folder it has made", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const { write, create, ports } = createPorts({ repoRoot: repoRoot.value });

    const applied = createRecordsStore(ports).apply({
      edit: {
        write: [{ file: debtFile.value, document: { version: 2, records: [] } }],
        remove: [],
      },
    });

    expect(applied).toEqual(OK);
    expect(create).toHaveBeenCalledWith({ path: "/work/shop/hone-records/debt" });
    expect(write).toHaveBeenCalledWith({
      path: "/work/shop/hone-records/debt/claimed-type.json",
      text: '{\n  "version": 2,\n  "records": []\n}\n',
    });
  });

  it("writes a repointed debt record as text that reads back through the wire as the same record", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const keptFile = createRepoPath("src/kept.ts");
    assert(keptFile.outcome === "ok");
    const { write, ports } = createPorts({ repoRoot: repoRoot.value });
    const held = createHeldRecords({
      held: [
        {
          file: debtFile.value,
          document: {
            version: 2,
            records: [
              { answers: "claimed-type#non-null-assertion", file: "src/moved.ts", note: "legacy" },
            ],
          },
        },
      ],
      recordsReader: { recordsReadingOf: vi.fn() },
    });
    const repointed = held.mapEditToWritten({
      edit: {
        write: [
          {
            file: debtFile.value,
            entries: [
              { kind: "read", place: { file: debtFile.value, index: 0 }, file: keptFile.value },
            ],
          },
        ],
        remove: [],
        removed: [],
      },
    });
    assert(repointed.outcome === "ok", "the held records write the repointed record");
    createRecordsStore(ports).apply({ edit: repointed.value });
    const written = write.mock.lastCall;
    assert(written !== undefined, "the store writes the document");
    const read = mapTextToJson({ text: written[0].text });
    assert(read.outcome === "ok", "the written text is JSON");
    const [record] = recordsDocumentSchema.parse(read.value).records;

    const parsed = debtWireSchema.parse(record);

    expect(parsed).toEqual({
      answers: { reaches: "one-check", symptom: "claimed-type", check: "non-null-assertion" },
      file: "src/kept.ts",
      note: "legacy",
    });
  });

  it("removes each file it is told to remove", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const otherFile = createRepoPath(OTHER_FILE);
    assert(otherFile.outcome === "ok");
    const { remove, ports } = createPorts({ repoRoot: repoRoot.value });

    const applied = createRecordsStore(ports).apply({
      edit: { write: [], remove: [debtFile.value, otherFile.value] },
    });

    expect(applied).toEqual(OK);
    expect(remove.mock.calls).toEqual([
      [{ path: "/work/shop/hone-records/debt/claimed-type.json" }],
      [{ path: "/work/shop/hone-records/debt/date-used-directly.json" }],
    ]);
  });

  it("stops at the first file it cannot write, and says which", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const otherFile = createRepoPath(OTHER_FILE);
    assert(otherFile.outcome === "ok");
    const { write, ports } = createPorts({ repoRoot: repoRoot.value });
    write.mockReturnValue({
      outcome: "failed",
      error: {
        kind: "unwritable",
        path: "/work/shop/hone-records/debt/claimed-type.json",
        detail: "EACCES",
      },
    });

    const applied = createRecordsStore(ports).apply({
      edit: {
        write: [
          { file: debtFile.value, document: { version: 2, records: [] } },
          { file: otherFile.value, document: { version: 2, records: [] } },
        ],
        remove: [],
      },
    });

    expect(applied).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unwritable",
        path: "/work/shop/hone-records/debt/claimed-type.json",
        detail: "EACCES",
      },
    });
    expect(write).toHaveBeenCalledTimes(1);
  });

  it("says which folder it could not make", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const debtFolder = createAbsoluteRoot("/work/shop/hone-records/debt");
    assert(debtFolder.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const { create, ports } = createPorts({ repoRoot: repoRoot.value });
    create.mockReturnValue({
      outcome: "failed",
      error: {
        kind: "directory-uncreatable",
        path: debtFolder.value,
        detail: "EROFS",
      },
    });

    const applied = createRecordsStore(ports).apply({
      edit: {
        write: [{ file: debtFile.value, document: { version: 2, records: [] } }],
        remove: [],
      },
    });

    expect(applied).toEqual({
      outcome: "failed",
      error: { kind: "file-unwritable", path: "/work/shop/hone-records/debt", detail: "EROFS" },
    });
  });

  it("says which file it could not remove", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const { remove, ports } = createPorts({ repoRoot: repoRoot.value });
    remove.mockReturnValue({
      outcome: "failed",
      error: {
        kind: "unremovable",
        path: "/work/shop/hone-records/debt/claimed-type.json",
        detail: "EBUSY",
      },
    });

    const applied = createRecordsStore(ports).apply({
      edit: { write: [], remove: [debtFile.value] },
    });

    expect(applied).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unwritable",
        path: "/work/shop/hone-records/debt/claimed-type.json",
        detail: "EBUSY",
      },
    });
  });
});
