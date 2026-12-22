import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { mapNestedRepositoryToLine } from "./nested-repository-lines.ts";

describe("mapNestedRepositoryToLine", () => {
  it("names the folder and the settings file it holds", () => {
    const folder = createRepoPath("packages/web");
    assert(folder.outcome === "ok");

    const line = mapNestedRepositoryToLine({ folder: folder.value });

    expect(line).toEqual(expect.stringMatching(/^packages\/web\b.*\bhone\.config\.json\b/u));
  });
});
