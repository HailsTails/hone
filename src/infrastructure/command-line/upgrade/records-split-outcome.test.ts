import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import { mapRecordsSplitToOutcome } from "./records-split-outcome.ts";

describe("mapRecordsSplitToOutcome", () => {
  it("prints each file written, then the file removed, and exits 0", () => {
    const paths = {
      carveOuts: "discipline-exceptions/file-carve-outs/cd-19.json",
      combined: "discipline-exceptions.json",
    };
    assert(areRepoPaths(paths));
    const { carveOuts, combined } = paths;

    const outcome = mapRecordsSplitToOutcome({
      split: {
        effect: "split",
        writes: [
          { path: carveOuts, effect: "written" },
          { path: combined, effect: "removed" },
        ],
      },
    });

    expect(outcome).toEqual({
      code: 0,
      text: "discipline-exceptions/file-carve-outs/cd-19.json written\ndiscipline-exceptions.json removed\n",
    });
  });

  it.each([
    {
      effect: "already-split",
      path: "discipline-exceptions",
      text: /^discipline-exceptions \S.*\n$/u,
    },
    {
      effect: "no-records",
      path: "discipline-exceptions.json",
      text: /^discipline-exceptions\.json \S.*\n$/u,
    },
  ] as const)(
    "prints one line naming $path and exits 0 when it is $effect",
    ({ effect, path, text }) => {
      const folder = createRepoPath(path);
      assert(folder.outcome === "ok");

      const outcome = mapRecordsSplitToOutcome({
        split: { effect, path: folder.value },
      });

      expect(outcome).toEqual({ code: 0, text: expect.stringMatching(text) });
    },
  );

  it("words a folder already split apart from a file holding no records", () => {
    const folder = createRepoPath("discipline-exceptions");
    assert(folder.outcome === "ok");

    const alreadySplit = mapRecordsSplitToOutcome({
      split: { effect: "already-split", path: folder.value },
    });
    const noRecords = mapRecordsSplitToOutcome({
      split: { effect: "no-records", path: folder.value },
    });

    expect(alreadySplit.text).not.toBe(noRecords.text);
  });
});
