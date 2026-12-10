import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { splitRecordsCommandOutcome } from "./record-command-outcomes.ts";

describe("splitRecordsCommandOutcome", () => {
  it("prints each file written, then the file removed, and exits 0", () => {
    const paths = everyOk({
      entries: [
        "discipline-exceptions/file-carve-outs/cd-19.json",
        "discipline-exceptions.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [carveOuts, combined] = paths.value;

    const outcome = splitRecordsCommandOutcome({
      result: {
        outcome: "ok",
        value: {
          effect: "split",
          writes: [
            { path: carveOuts, effect: "written" },
            { path: combined, effect: "removed" },
          ],
        },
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
      text: "discipline-exceptions already holds the records split: nothing to split\n",
    },
    {
      effect: "no-records",
      path: "discipline-exceptions.json",
      text: "discipline-exceptions.json holds no records: nothing to split\n",
    },
  ] as const)(
    "prints one line and exits 0 when there is nothing to split: $text",
    ({ effect, path, text }) => {
      const folder = createRepoPath(path);
      assert(folder.outcome === "ok");

      const outcome = splitRecordsCommandOutcome({
        result: { outcome: "ok", value: { effect, path: folder.value } },
      });

      expect(outcome).toEqual({ code: 0, text });
    },
  );

  it("prints the load failure and exits 2 when the records cannot be split", () => {
    const outcome = splitRecordsCommandOutcome({
      result: {
        outcome: "failed",
        error: {
          kind: "records-unsplittable",
          path: "discipline-exceptions.json",
          detail: "exceptions[1] names no discipline",
        },
      },
    });

    expect(outcome).toEqual({
      code: 2,
      text: "load failure: records-unsplittable discipline-exceptions.json exceptions[1] names no discipline\n",
    });
  });
});
