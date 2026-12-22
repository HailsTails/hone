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

    expect(line).toEqual(
      expect.stringMatching(/^hone\.config\.json exclude dist\b.*\bpnpm exec hone prune-debt\b/u),
    );
  });
});

describe("mapRemovedExcludeToLine", () => {
  it("names the exclude entry prune-debt removed", () => {
    const exclude = createRepoPath("dist");
    assert(exclude.outcome === "ok");

    const line = mapRemovedExcludeToLine({ exclude: exclude.value });

    expect(line).toEqual(
      expect.stringMatching(/^hone\.config\.json exclude dist removed\b.*\bstale\b/u),
    );
  });
});
