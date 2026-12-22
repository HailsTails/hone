import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryRemovalPort } from "../../../../application/ports/file-system/directory-removal-port.ts";
import type { FileCreationPort } from "../../../../application/ports/file-system/file-creation-port.ts";
import type { FileRemovalPort } from "../../../../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { everyOk } from "../../../../domain/settings/every-ok.ts";
import type { MeasurementSessions } from "./measurement-sessions.ts";
import { createSessionClosingWrites } from "./session-closing-writes.ts";

describe("createSessionClosingWrites", () => {
  it("gives back each change's own outcome and passes reads on untouched", () => {
    const paths = everyOk({
      entries: ["/repo/config/new.mjs", "/repo/config"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(paths.outcome === "ok");
    const [created, folder] = paths.value;
    const read = vi.fn<FileTextPort["read"]>();
    const exists = vi.fn<FileTextPort["exists"]>();
    const writes = createSessionClosingWrites({
      fileText: {
        read,
        exists,
        write: vi.fn<FileTextPort["write"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "unwritable", path: "/repo/hone.config.json", detail: "EACCES" },
        }),
      },
      fileCreation: {
        createNew: vi
          .fn<FileCreationPort["createNew"]>()
          .mockReturnValue({ outcome: "failed", error: { kind: "already-exists", path: created } }),
      },
      fileRemoval: {
        remove: vi
          .fn<FileRemovalPort["remove"]>()
          .mockReturnValue({ outcome: "ok", value: undefined }),
      },
      directoryRemoval: {
        removeEmpty: vi
          .fn<DirectoryRemovalPort["removeEmpty"]>()
          .mockReturnValue({ outcome: "ok", value: undefined }),
      },
      sessions: { closeReaching: vi.fn<MeasurementSessions["closeReaching"]>() },
    });

    const wrote = writes.fileText.write({ path: "/repo/hone.config.json", text: "{}" });
    const creation = writes.fileCreation.createNew({ path: created, text: "export {};" });
    const removal = writes.fileRemoval.remove({ path: "/repo/disciplines.json" });
    const folderRemoval = writes.directoryRemoval.removeEmpty({ path: folder });

    expect({
      outcomes: [wrote, creation, removal, folderRemoval],
      passedOn: { read: writes.fileText.read, exists: writes.fileText.exists },
    }).toEqual({
      outcomes: [
        {
          outcome: "failed",
          error: { kind: "unwritable", path: "/repo/hone.config.json", detail: "EACCES" },
        },
        { outcome: "failed", error: { kind: "already-exists", path: "/repo/config/new.mjs" } },
        { outcome: "ok", value: undefined },
        { outcome: "ok", value: undefined },
      ],
      passedOn: { read, exists },
    });
  });

  it("makes each change it is asked for and closes the sessions that change's path reaches", () => {
    const paths = everyOk({
      entries: ["/repo/config/new.mjs", "/repo/config"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(paths.outcome === "ok");
    const [created, folder] = paths.value;
    const write = vi.fn<FileTextPort["write"]>();
    const createNew = vi.fn<FileCreationPort["createNew"]>();
    const remove = vi.fn<FileRemovalPort["remove"]>();
    const removeEmpty = vi.fn<DirectoryRemovalPort["removeEmpty"]>();
    const closeReaching = vi.fn<MeasurementSessions["closeReaching"]>();
    const writes = createSessionClosingWrites({
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: vi.fn<FileTextPort["exists"]>(),
        write,
      },
      fileCreation: { createNew },
      fileRemoval: { remove },
      directoryRemoval: { removeEmpty },
      sessions: { closeReaching },
    });

    writes.fileText.write({ path: "/repo/hone.config.json", text: "{}" });
    writes.fileCreation.createNew({ path: created, text: "export {};" });
    writes.fileRemoval.remove({ path: "/repo/disciplines.json" });
    writes.directoryRemoval.removeEmpty({ path: folder });

    expect({
      written: write.mock.calls,
      created: createNew.mock.calls,
      removed: remove.mock.calls,
      emptied: removeEmpty.mock.calls,
      closed: closeReaching.mock.calls,
    }).toEqual({
      written: [[{ path: "/repo/hone.config.json", text: "{}" }]],
      created: [[{ path: "/repo/config/new.mjs", text: "export {};" }]],
      removed: [[{ path: "/repo/disciplines.json" }]],
      emptied: [[{ path: "/repo/config" }]],
      closed: [
        [{ path: "/repo/hone.config.json" }],
        [{ path: "/repo/config/new.mjs" }],
        [{ path: "/repo/disciplines.json" }],
        [{ path: "/repo/config" }],
      ],
    });
  });
});
