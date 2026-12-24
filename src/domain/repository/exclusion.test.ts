import { assert, describe, expect, it } from "vitest";

import { createUnmatchedExcludes, exclusionOf } from "./exclusion.ts";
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

describe("createUnmatchedExcludes", () => {
  it("names an entry listed twice once", () => {
    const distFolder = createRepoPath("dist");
    assert(distFolder.outcome === "ok");
    const basketFile = createRepoPath("src/basket.ts");
    assert(basketFile.outcome === "ok");

    const unmatched = createUnmatchedExcludes({
      excluded: [distFolder.value, distFolder.value],
      tracked: [basketFile.value],
    });

    expect(unmatched).toEqual([distFolder.value]);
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
      tracked: [vendoredBasketFile.value, basketFile.value],
    });

    expect(unmatched).toEqual([distFolder.value, vendoredCopyFolder.value]);
  });
});
