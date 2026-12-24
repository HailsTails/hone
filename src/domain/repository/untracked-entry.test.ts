import { describe, expect, it } from "vitest";

import { createUntrackedEntry } from "./untracked-entry.ts";

describe("createUntrackedEntry", () => {
  it("holds a repository path as a file", () => {
    const entry = createUntrackedEntry("src/new.ts");

    expect(entry).toEqual({ kind: "file", path: "src/new.ts" });
  });

  it.each([
    { listed: "a folder that is its own git repository", name: "vendor/clone/" },
    { listed: "the macOS folder icon", name: "Icon\r" },
    { listed: "a name with a backslash", name: String.raw`src/a\b.ts` },
    { listed: "a name outside the repository", name: "../outside.ts" },
  ])("keeps $listed as a name, never as a path", ({ name }) => {
    const entry = createUntrackedEntry(name);

    expect(entry).toEqual({ kind: "no-repo-path", name });
  });
});
