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
  it("makes each change, then closes the sessions its path reaches, and gives back the change's outcome", () => {
    const paths = everyOk({
      entries: ["/repo/config/new.mjs", "/repo/config"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(paths.outcome === "ok");
    const [created, folder] = paths.value;
    const order: string[] = [];
    const closeReaching = vi
      .fn<MeasurementSessions["closeReaching"]>()
      .mockImplementation(({ path }) => order.push(`closed ${path}`));
    const write = vi.fn<FileTextPort["write"]>().mockImplementation(({ path }) => {
      order.push(`wrote ${path}`);
      return { outcome: "failed", error: { kind: "unwritable", path, detail: "EACCES" } };
    });
    const createNew = vi.fn<FileCreationPort["createNew"]>().mockImplementation(({ path }) => {
      order.push(`created ${path}`);
      return { outcome: "ok", value: undefined };
    });
    const remove = vi.fn<FileRemovalPort["remove"]>().mockImplementation(({ path }) => {
      order.push(`removed ${path}`);
      return { outcome: "ok", value: undefined };
    });
    const removeEmpty = vi
      .fn<DirectoryRemovalPort["removeEmpty"]>()
      .mockImplementation(({ path }) => {
        order.push(`removed folder ${path}`);
        return { outcome: "ok", value: undefined };
      });
    const read = vi.fn<FileTextPort["read"]>();
    const exists = vi.fn<FileTextPort["exists"]>();
    const writes = createSessionClosingWrites({
      fileText: { read, exists, write },
      fileCreation: { createNew },
      fileRemoval: { remove },
      directoryRemoval: { removeEmpty },
      sessions: { closeReaching },
    });

    const wrote = writes.fileText.write({ path: "/repo/hone.config.json", text: "{}" });
    const creation = writes.fileCreation.createNew({ path: created, text: "export {};" });
    const removal = writes.fileRemoval.remove({ path: "/repo/disciplines.json" });
    const folderRemoval = writes.directoryRemoval.removeEmpty({ path: folder });

    expect({
      outcomes: [wrote, creation, removal, folderRemoval],
      order,
      passedOn: { read: writes.fileText.read, exists: writes.fileText.exists },
    }).toEqual({
      outcomes: [
        {
          outcome: "failed",
          error: { kind: "unwritable", path: "/repo/hone.config.json", detail: "EACCES" },
        },
        { outcome: "ok", value: undefined },
        { outcome: "ok", value: undefined },
        { outcome: "ok", value: undefined },
      ],
      order: [
        "wrote /repo/hone.config.json",
        "closed /repo/hone.config.json",
        "created /repo/config/new.mjs",
        "closed /repo/config/new.mjs",
        "removed /repo/disciplines.json",
        "closed /repo/disciplines.json",
        "removed folder /repo/config",
        "closed /repo/config",
      ],
      passedOn: { read, exists },
    });
  });
});
