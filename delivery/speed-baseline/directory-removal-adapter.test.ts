import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryTreePort } from "../../src/application/ports/file-system/directory-tree-port.ts";
import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { createDirectoryRemovalPort } from "./directory-removal-adapter.ts";

describe("createDirectoryRemovalPort remove", () => {
  it("removes the whole directory", () => {
    const copy = createAbsoluteRoot("/work/copy");
    assert(copy.outcome === "ok");
    const remove = vi
      .fn<DirectoryTreePort["remove"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const directories = createDirectoryRemovalPort({ tree: { remove } });

    const removed = directories.remove({ directory: copy.value });

    expect({ removed, tree: remove.mock.calls }).toEqual({
      removed: { outcome: "ok", value: null },
      tree: [[{ path: "/work/copy" }]],
    });
  });

  it("names the directory it could not remove", () => {
    const copy = createAbsoluteRoot("/work/copy");
    assert(copy.outcome === "ok");
    const remove = vi.fn<DirectoryTreePort["remove"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "directory-tree-unremovable",
        path: copy.value,
        detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
      },
    });
    const directories = createDirectoryRemovalPort({ tree: { remove } });

    const removed = directories.remove({ directory: copy.value });

    expect(removed).toEqual({
      outcome: "failed",
      error: {
        kind: "directory-unremoved",
        directory: "/work/copy",
        detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
      },
    });
  });
});
