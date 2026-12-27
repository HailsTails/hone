import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { createDiskFile } from "./disk-file.ts";
import { textsDisk } from "./pieces/walker-disk.ts";

describe("createDiskFile", () => {
  it("reads the file's text beneath the disk's root", () => {
    const file = createRepoPath("packages/app/package.json");
    assert(file.outcome === "ok");
    const disk = textsDisk({ root: "/repo", texts: { "packages/app/package.json": "{}" } });

    const text = createDiskFile({ disk, file: file.value }).readText();

    expect(text).toEqual({ outcome: "ok", value: "{}" });
  });

  it("names the file it could not read", () => {
    const file = createRepoPath("package.json");
    assert(file.outcome === "ok");
    const disk = textsDisk({ root: "/repo", texts: {} });

    const text = createDiskFile({ disk, file: file.value }).readText();

    expect(text).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", file: file.value, detail: expect.any(String) },
    });
  });
});
