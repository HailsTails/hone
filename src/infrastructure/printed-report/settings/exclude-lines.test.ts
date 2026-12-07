import { describe, expect, it } from "vitest";

import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import {
  mapNestedRepositoryToLine,
  mapRemovedExcludeToLine,
  mapStaleExcludeToLine,
} from "./exclude-lines.ts";

describe("mapStaleExcludeToLine", () => {
  it("names the exclude entry, says it has no effect, and gives the prune command", () => {
    const line = mapStaleExcludeToLine({
      exclude: repoPathOf("dist"),
      pruneCommand: "pnpm exec hone prune-debt",
    });

    expect(line).toBe(
      "hone.config.json exclude dist; it matches no tracked file, and a run reads only tracked files, so it has no effect: run pnpm exec hone prune-debt to remove it",
    );
  });
});

describe("mapRemovedExcludeToLine", () => {
  it("names the exclude entry prune-debt removed", () => {
    const line = mapRemovedExcludeToLine({ exclude: repoPathOf("dist") });

    expect(line).toBe("hone.config.json exclude dist removed: stale, it matches no tracked file");
  });
});

describe("mapNestedRepositoryToLine", () => {
  it("names the folder and says its own check judges it", () => {
    const line = mapNestedRepositoryToLine({ folder: repoPathOf("packages/web") });

    expect(line).toBe(
      "packages/web: holds its own hone.config.json, so this run leaves it to that folder's own check",
    );
  });
});
