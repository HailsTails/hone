import { assert, describe, expect, it } from "vitest";

import { mapListedEntriesToPaths, mapListedEntriesToUnheldNames } from "./listed-entry.ts";
import { createRepoPath } from "./repo-path.ts";

describe("mapListedEntriesToPaths", () => {
  it("keeps the paths of the files, in order, and leaves out each name Hone can't hold", () => {
    const first = createRepoPath("src/a.ts");
    assert(first.outcome === "ok");
    const second = createRepoPath("src/b.ts");
    assert(second.outcome === "ok");

    const paths = mapListedEntriesToPaths({
      entries: [
        { kind: "file", path: first.value },
        { kind: "unheld", name: "src/z\uDCFF.ts" },
        { kind: "file", path: second.value },
      ],
    });

    expect(paths).toEqual(["src/a.ts", "src/b.ts"]);
  });
});

describe("mapListedEntriesToUnheldNames", () => {
  it("keeps each name Hone can't hold, in order, and leaves out the files", () => {
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");

    const names = mapListedEntriesToUnheldNames({
      entries: [
        { kind: "unheld", name: "src/z\uDCFF.ts" },
        { kind: "file", path: file.value },
        { kind: "unheld", name: "../outside.ts" },
      ],
    });

    expect(names).toEqual(["src/z\uDCFF.ts", "../outside.ts"]);
  });
});
