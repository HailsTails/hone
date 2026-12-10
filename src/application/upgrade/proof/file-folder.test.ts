import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { mapFileToFolder } from "./file-folder.ts";

describe("mapFileToFolder", () => {
  it("names the folder a file sits in", () => {
    const file = createRepoPath("packages/a/hone.eslint.mjs");
    assert(file.outcome === "ok");

    const folder = mapFileToFolder({ file: file.value });

    expect(folder).toBe("packages/a");
  });

  it("names the repository root with an empty folder", () => {
    const file = createRepoPath("hone.eslint.mjs");
    assert(file.outcome === "ok");

    const folder = mapFileToFolder({ file: file.value });

    expect(folder).toBe("");
  });
});
