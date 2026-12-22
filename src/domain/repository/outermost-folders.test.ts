import { describe, expect, it } from "vitest";

import { createOutermostFolders } from "./outermost-folders.ts";

describe("createOutermostFolders", () => {
  it.each([
    { given: "no folders", folders: [], outermost: [] },
    { given: "two side by side", folders: ["a", "b"], outermost: ["a", "b"] },
    { given: "a folder inside another", folders: ["a/b", "a"], outermost: ["a"] },
    { given: "a folder two levels in", folders: ["a", "a/b/c"], outermost: ["a"] },
    {
      given: "a name that only starts like another",
      folders: ["app", "app-web"],
      outermost: ["app", "app-web"],
    },
  ])("keeps only the outermost of $given", ({ folders, outermost }) => {
    const kept = createOutermostFolders({ folders });

    expect(kept).toEqual(outermost);
  });
});
