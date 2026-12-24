import { assert, describe, expect, it } from "vitest";

import { createUnmatchedExcludes, exclusionOf, mapNameToExclusion } from "./exclusion.ts";
import { createRepoPath } from "./repo-path.ts";

const VENDORED = "src/vendored";

describe("exclusionOf", () => {
  it.each([
    { name: "the excluded path itself", path: "src/vendored", exclusion: "excluded" },
    {
      name: "a file inside the excluded folder",
      path: "src/vendored/basket.ts",
      exclusion: "excluded",
    },
    {
      name: "a file in a folder nested in the excluded folder",
      path: "src/vendored/prices/total.ts",
      exclusion: "excluded",
    },
    {
      name: "a file in a sibling folder sharing the excluded folder's name as a prefix",
      path: "src/vendored-copy/basket.ts",
      exclusion: "checked",
    },
    {
      name: "a file outside the excluded folder",
      path: "src/basket.ts",
      exclusion: "checked",
    },
  ] as const)("judges $name $exclusion", ({ path, exclusion }) => {
    const vendored = createRepoPath(VENDORED);
    assert(vendored.outcome === "ok");
    const judgedPath = createRepoPath(path);
    assert(judgedPath.outcome === "ok");

    const judged = exclusionOf({ path: judgedPath.value, excluded: [vendored.value] });

    expect(judged).toBe(exclusion);
  });

  it("checks every path when nothing is excluded", () => {
    const basketFile = createRepoPath("src/basket.ts");
    assert(basketFile.outcome === "ok");

    const exclusion = exclusionOf({ path: basketFile.value, excluded: [] });

    expect(exclusion).toBe("checked");
  });
});

describe("mapNameToExclusion", () => {
  it.each([
    {
      name: "a name inside the excluded folder",
      text: "src/vendored/\uDCE9.txt",
      exclusion: "excluded",
    },
    {
      name: "a name in a sibling folder sharing the excluded folder's name as a prefix",
      text: "src/vendored-copy/\uDCE9.txt",
      exclusion: "checked",
    },
    { name: "a name outside the excluded folder", text: "src/\uDCE9.txt", exclusion: "checked" },
  ] as const)(
    "judges $name $exclusion, though Hone can't hold it as a path",
    ({ text, exclusion }) => {
      const vendored = createRepoPath(VENDORED);
      assert(vendored.outcome === "ok");

      const judged = mapNameToExclusion({ name: text, excluded: [vendored.value] });

      expect(judged).toBe(exclusion);
    },
  );
});

describe("createUnmatchedExcludes", () => {
  it("names an entry listed twice once", () => {
    const distFolder = createRepoPath("dist");
    assert(distFolder.outcome === "ok");

    const unmatched = createUnmatchedExcludes({
      excluded: [distFolder.value, distFolder.value],
      trackedNames: ["src/basket.ts"],
    });

    expect(unmatched).toEqual([distFolder.value]);
  });

  it("counts an entry matched only by a name Hone can't hold as matched", () => {
    const vendored = createRepoPath(VENDORED);
    assert(vendored.outcome === "ok");

    const unmatched = createUnmatchedExcludes({
      excluded: [vendored.value],
      trackedNames: ["src/vendored/\uDCE9.txt"],
    });

    expect(unmatched).toEqual([]);
  });

  it("keeps, in settings order, each entry that matches no tracked path", () => {
    const distFolder = createRepoPath("dist");
    assert(distFolder.outcome === "ok");
    const vendored = createRepoPath(VENDORED);
    assert(vendored.outcome === "ok");
    const vendoredCopyFolder = createRepoPath("src/vendored-copy");
    assert(vendoredCopyFolder.outcome === "ok");
    const basketFile = createRepoPath("src/basket.ts");
    assert(basketFile.outcome === "ok");
    const vendoredBasketFile = createRepoPath("src/vendored/basket.ts");
    assert(vendoredBasketFile.outcome === "ok");

    const unmatched = createUnmatchedExcludes({
      excluded: [distFolder.value, vendored.value, vendoredCopyFolder.value, basketFile.value],
      trackedNames: [vendoredBasketFile.value, basketFile.value],
    });

    expect(unmatched).toEqual([distFolder.value, vendoredCopyFolder.value]);
  });
});
