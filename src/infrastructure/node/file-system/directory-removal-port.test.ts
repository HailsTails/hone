import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import {
  createDirectoryRemovalPort,
  type DirectoryRemovalSurface,
} from "./directory-removal-port.ts";

const FOLDER = "/repo/discipline-exceptions";

describe("createDirectoryRemovalPort", () => {
  it("removes the empty directory at the path through the surface", () => {
    const folder = createAbsoluteRoot(FOLDER);
    assert(folder.outcome === "ok");
    const removeEmpty = vi.fn<DirectoryRemovalSurface["removeEmpty"]>();

    const removed = createDirectoryRemovalPort({ surface: { removeEmpty } }).removeEmpty({
      path: folder.value,
    });

    expect(removed).toEqual({ outcome: "ok", value: undefined });
    expect(removeEmpty).toHaveBeenCalledWith({ path: folder.value });
  });

  it("reports a removal the surface refuses as unremovable with its detail", () => {
    const folder = createAbsoluteRoot(FOLDER);
    assert(folder.outcome === "ok");
    const removeEmpty = vi
      .fn<DirectoryRemovalSurface["removeEmpty"]>()
      .mockThrow(new Error("ENOTEMPTY: directory not empty"));

    const removed = createDirectoryRemovalPort({ surface: { removeEmpty } }).removeEmpty({
      path: folder.value,
    });

    expect(removed).toEqual({
      outcome: "failed",
      error: {
        kind: "directory-unremovable",
        path: folder.value,
        detail: { kind: "parser-text", parser: "node", text: "ENOTEMPTY: directory not empty" },
      },
    });
  });
});
