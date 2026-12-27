import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import type { createTemporaryDirectoryOutside } from "../../src/infrastructure/node/file-system/temporary-directory-port.ts";
import { createTemporaryFolderPort } from "./temporary-folder-adapter.ts";

describe("createTemporaryFolderPort write", () => {
  it("allocates a sample's temporary folder outside its copy", () => {
    const copy = createAbsoluteRoot("/work/copy");
    assert(copy.outcome === "ok");
    const allocated = createAbsoluteRoot("/tmp/hone-4f2a");
    assert(allocated.outcome === "ok");
    const allocateOutside = vi
      .fn<typeof createTemporaryDirectoryOutside>()
      .mockReturnValue({ outcome: "ok", value: allocated.value });
    const temporaryFolders = createTemporaryFolderPort({ allocateOutside });

    const folder = temporaryFolders.write({ place: "sample", outside: copy.value });

    expect({ folder, requested: allocateOutside.mock.calls }).toEqual({
      folder: { outcome: "ok", value: "/tmp/hone-4f2a" },
      requested: [[{ outside: "/work/copy" }]],
    });
  });

  it.each([
    { place: "sample", kind: "temporary-folder-unwritten" },
    { place: "target-index", kind: "target-index-directory-uncreatable" },
  ] as const)("names a $place folder it cannot allocate as $kind", ({ place, kind }) => {
    const repoRoot = createAbsoluteRoot("/work/repo");
    assert(repoRoot.outcome === "ok");
    const allocateOutside = vi.fn<typeof createTemporaryDirectoryOutside>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "temporary-directory-failed",
        failure: {
          kind: "parser-text",
          parser: "node",
          text: "system temporary path is unavailable",
        },
      },
    });
    const temporaryFolders = createTemporaryFolderPort({ allocateOutside });

    const folder = temporaryFolders.write({ place, outside: repoRoot.value });

    expect(folder).toEqual({
      outcome: "failed",
      error: { kind, detail: "system temporary path is unavailable" },
    });
  });
});
