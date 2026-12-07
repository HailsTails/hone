import { describe, expect, it } from "vitest";

import { repoPathOf } from "../../domain/repository/repo-path-of.ts";
import { mapNestedRepositoryToLine } from "./nested-repository-lines.ts";

describe("mapNestedRepositoryToLine", () => {
  it("names the folder and says the run leaves it to that folder's own check", () => {
    const line = mapNestedRepositoryToLine({ folder: repoPathOf("packages/web") });

    expect(line).toBe(
      "packages/web: holds its own hone.config.json, so this run leaves it to that folder's own check",
    );
  });
});
