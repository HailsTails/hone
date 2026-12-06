import { assert, describe, expect, it } from "vitest";

import { typescriptFilesOf } from "./checked-tree.ts";
import { createRepoPath } from "./repo-path.ts";

describe("typescriptFilesOf", () => {
  it("gives the tracked files with a TypeScript extension, and no other", () => {
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");
    const bFile = createRepoPath("src/b.tsx");
    assert(bFile.outcome === "ok");
    const cMtsFile = createRepoPath("src/c.mts");
    assert(cMtsFile.outcome === "ok");
    const dCtsFile = createRepoPath("src/d.cts");
    assert(dCtsFile.outcome === "ok");
    const eFile = createRepoPath("src/e.js");
    assert(eFile.outcome === "ok");
    const rEADMEFile = createRepoPath("README.md");
    assert(rEADMEFile.outcome === "ok");

    const typescriptFiles = typescriptFilesOf({
      tracked: [
        aFile.value,
        bFile.value,
        cMtsFile.value,
        dCtsFile.value,
        eFile.value,
        rEADMEFile.value,
      ],
    });

    expect(typescriptFiles).toEqual(["src/a.ts", "src/b.tsx", "src/c.mts", "src/d.cts"]);
  });
});
