import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { mapNestedRepositoryToLine } from "./nested-repository-lines.ts";

describe("mapNestedRepositoryToLine", () => {
  it("names the folder and says the run leaves it to that folder's own check", () => {
    const folder = createRepoPath("packages/web");
    assert(folder.outcome === "ok");

    const line = mapNestedRepositoryToLine({ folder: folder.value });

    expect(line).toBe(
      "packages/web: holds its own hone.config.json, so this run leaves it to that folder's own check",
    );
  });
});
