import { describe, expect, it } from "vitest";

import { isRepositoryFolder } from "./repository-folder.ts";

describe("isRepositoryFolder", () => {
  it.each([".", "src", "apps/web"])("takes %s as a folder of the repository", (text) => {
    const isFolder = isRepositoryFolder(text);

    expect(isFolder).toBe(true);
  });

  it.each(["", "..", "./src", "src/.", "/src"])("refuses %j", (text) => {
    const isFolder = isRepositoryFolder(text);

    expect(isFolder).toBe(false);
  });
});
