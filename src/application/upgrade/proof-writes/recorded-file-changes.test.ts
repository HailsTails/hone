import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import type { FileRemovalPort } from "../../ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import { createRecordedFileChanges } from "./recorded-file-changes.ts";

const FILE = "/repo/disciplines.eslint.mjs";

const WRITTEN = { outcome: "ok", value: undefined } as const;

const DISK_FULL = {
  outcome: "failed",
  error: { kind: "unwritable", path: FILE, detail: "disk full" },
} as const;

describe("createRecordedFileChanges", () => {
  it("records a write to a file that exists with the text it held", () => {
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const write = vi.fn<FileTextPort["write"]>().mockReturnValueOnce(WRITTEN);
    const recorded = createRecordedFileChanges({
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: "drifted" }),
        write,
      },
    });

    const answered = recorded.fileText.write({ path: file.value, text: "regenerated" });
    const writes = recorded.writes();

    expect(answered).toEqual(WRITTEN);
    expect(writes).toEqual([{ kind: "file-replaced", path: file.value, original: "drifted" }]);
    expect(write.mock.calls).toEqual([[{ path: file.value, text: "regenerated" }]]);
  });

  it("records a write to an absent file as a file created", () => {
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const recorded = createRecordedFileChanges({
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("absent"),
        read: vi.fn<FileTextPort["read"]>(),
        write: vi.fn<FileTextPort["write"]>().mockReturnValueOnce(WRITTEN),
      },
    });

    const answered = recorded.fileText.write({ path: file.value, text: "regenerated" });
    const writes = recorded.writes();

    expect(answered).toEqual(WRITTEN);
    expect(writes).toEqual([{ kind: "file-created", path: file.value }]);
  });

  it("records a failed write to a file that exists, since it may have changed part of it", () => {
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const recorded = createRecordedFileChanges({
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: "drifted" }),
        write: vi.fn<FileTextPort["write"]>().mockReturnValueOnce(DISK_FULL),
      },
    });

    const answered = recorded.fileText.write({ path: file.value, text: "regenerated" });
    const writes = recorded.writes();

    expect(answered).toEqual(DISK_FULL);
    expect(writes).toEqual([{ kind: "file-replaced", path: file.value, original: "drifted" }]);
  });

  it("records a failed write to an absent file only when it left a file there", () => {
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const recorded = createRecordedFileChanges({
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("absent")
          .mockReturnValueOnce("absent")
          .mockReturnValueOnce("absent")
          .mockReturnValueOnce("present"),
        read: vi.fn<FileTextPort["read"]>(),
        write: vi
          .fn<FileTextPort["write"]>()
          .mockReturnValueOnce(DISK_FULL)
          .mockReturnValueOnce(DISK_FULL),
      },
    });

    const leftNothing = recorded.fileText.write({ path: file.value, text: "regenerated" });
    const afterNothing = recorded.writes();
    const leftPart = recorded.fileText.write({ path: file.value, text: "regenerated" });
    const afterPart = recorded.writes();

    expect([leftNothing, afterNothing, leftPart, afterPart]).toEqual([
      DISK_FULL,
      [],
      DISK_FULL,
      [{ kind: "file-created", path: file.value }],
    ]);
  });

  it("refuses to write a file it cannot read to put back, writing and recording nothing", () => {
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const write = vi.fn<FileTextPort["write"]>();
    const recorded = createRecordedFileChanges({
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
        read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
          outcome: "failed",
          error: { kind: "unreadable", path: FILE, detail: "EACCES" },
        }),
        write,
      },
    });

    const answered = recorded.fileText.write({ path: file.value, text: "regenerated" });
    const recordedWrites = recorded.writes();

    expect(answered).toEqual({
      outcome: "failed",
      error: { kind: "unwritable", path: file.value, detail: "EACCES" },
    });
    expect([recordedWrites, write.mock.calls]).toEqual([[], []]);
  });

  it("records a removed file with the text it held", () => {
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValueOnce(WRITTEN);
    const recorded = createRecordedFileChanges({
      fileRemoval: { remove },
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>(),
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: "orphaned" }),
        write: vi.fn<FileTextPort["write"]>(),
      },
    });

    const answered = recorded.fileRemoval.remove({ path: file.value });
    const writes = recorded.writes();

    expect(answered).toEqual(WRITTEN);
    expect(writes).toEqual([{ kind: "file-removed", path: file.value, original: "orphaned" }]);
    expect(remove.mock.calls).toEqual([[{ path: file.value }]]);
  });

  it("records a failed removal only when the file is gone", () => {
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const busy = {
      outcome: "failed",
      error: { kind: "unremovable", path: FILE, detail: "EBUSY" },
    } as const;
    const recorded = createRecordedFileChanges({
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>().mockReturnValue(busy) },
      fileText: {
        exists: vi
          .fn<FileTextPort["exists"]>()
          .mockReturnValueOnce("present")
          .mockReturnValueOnce("absent"),
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "orphaned" }),
        write: vi.fn<FileTextPort["write"]>(),
      },
    });

    const stillThere = recorded.fileRemoval.remove({ path: file.value });
    const afterStillThere = recorded.writes();
    const gone = recorded.fileRemoval.remove({ path: file.value });
    const afterGone = recorded.writes();

    expect([stillThere, afterStillThere, gone, afterGone]).toEqual([
      busy,
      [],
      busy,
      [{ kind: "file-removed", path: file.value, original: "orphaned" }],
    ]);
  });

  it("records a removed link whose target is already gone, and nothing when no link was there", () => {
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const missing = {
      outcome: "failed",
      error: { kind: "unremovable", path: FILE, detail: "ENOENT" },
    } as const;
    const removed = { outcome: "ok", value: undefined } as const;
    const recorded = createRecordedFileChanges({
      fileRemoval: {
        remove: vi
          .fn<FileRemovalPort["remove"]>()
          .mockReturnValueOnce(missing)
          .mockReturnValueOnce(removed),
      },
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "unreadable", path: FILE, detail: "ENOENT" },
        }),
        write: vi.fn<FileTextPort["write"]>(),
      },
    });

    const nothingThere = recorded.fileRemoval.remove({ path: file.value });
    const afterNothingThere = recorded.writes();
    const brokenLink = recorded.fileRemoval.remove({ path: file.value });
    const afterBrokenLink = recorded.writes();

    expect([nothingThere, afterNothingThere, brokenLink, afterBrokenLink]).toEqual([
      missing,
      [],
      removed,
      [{ kind: "broken-link-removed", path: file.value }],
    ]);
  });

  it("refuses to remove a file it cannot read to put back, removing and recording nothing", () => {
    const remove = vi.fn<FileRemovalPort["remove"]>();
    const recorded = createRecordedFileChanges({
      fileRemoval: { remove },
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
        read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
          outcome: "failed",
          error: { kind: "unreadable", path: FILE, detail: "EACCES" },
        }),
        write: vi.fn<FileTextPort["write"]>(),
      },
    });

    const answered = recorded.fileRemoval.remove({ path: FILE });
    const writes = recorded.writes();

    expect(answered).toEqual({
      outcome: "failed",
      error: { kind: "unremovable", path: FILE, detail: "EACCES" },
    });
    expect([writes, remove.mock.calls]).toEqual([[], []]);
  });

  it("refuses to remove a file at a path that is not absolute, reading and removing nothing", () => {
    const remove = vi.fn<FileRemovalPort["remove"]>();
    const read = vi.fn<FileTextPort["read"]>();
    const recorded = createRecordedFileChanges({
      fileRemoval: { remove },
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>(),
        read,
        write: vi.fn<FileTextPort["write"]>(),
      },
    });

    const answered = recorded.fileRemoval.remove({ path: "old/disciplines.eslint.mjs" });
    const writes = recorded.writes();

    expect(answered.outcome).toBe("failed");
    expect([writes, read.mock.calls, remove.mock.calls]).toEqual([[], [], []]);
  });
});
