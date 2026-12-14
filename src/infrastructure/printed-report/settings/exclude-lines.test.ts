import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { mapRemovedExcludeToLine, mapStaleExcludeToLine } from "./exclude-lines.ts";

describe("mapStaleExcludeToLine", () => {
  it("names the exclude entry, says it has no effect, and gives the prune command", () => {
    const exclude = createRepoPath("dist");
    assert(exclude.outcome === "ok");

    const line = mapStaleExcludeToLine({
      exclude: exclude.value,
      pruneCommand: "pnpm exec hone prune-debt",
    });

    expect(line).toBe(
      "hone.config.json exclude dist; it matches no tracked file, and a run reads only tracked files, so it has no effect: run pnpm exec hone prune-debt to remove it",
    );
  });
});

describe("mapRemovedExcludeToLine", () => {
  it("names the exclude entry prune-debt removed", () => {
    const exclude = createRepoPath("dist");
    assert(exclude.outcome === "ok");

    const line = mapRemovedExcludeToLine({ exclude: exclude.value });

    expect(line).toBe("hone.config.json exclude dist removed: stale, it matches no tracked file");
  });
});
