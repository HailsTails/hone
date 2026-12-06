import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { mapFileToFolder } from "./file-folder.ts";

describe("mapFileToFolder", () => {
  it("names the folder a file sits in", () => {
    const honeEslintFile = createRepoPath("packages/a/hone.eslint.mjs");
    assert(honeEslintFile.outcome === "ok");

    const file = honeEslintFile.value;

    const folder = mapFileToFolder({ file });

    expect(folder).toBe("packages/a");
  });

  it("names the repository root with an empty folder", () => {
    const honeEslintFile = createRepoPath("hone.eslint.mjs");
    assert(honeEslintFile.outcome === "ok");

    const file = honeEslintFile.value;

    const folder = mapFileToFolder({ file });

    expect(folder).toBe("");
  });
});
