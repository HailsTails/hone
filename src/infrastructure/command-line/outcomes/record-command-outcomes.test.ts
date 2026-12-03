import { describe, expect, it } from "vitest";

import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import { splitRecordsCommandOutcome } from "./record-command-outcomes.ts";

describe("splitRecordsCommandOutcome", () => {
  it("prints each file written, then the file removed, and exits 0", () => {
    expect(
      splitRecordsCommandOutcome({
        result: {
          outcome: "ok",
          value: {
            effect: "split",
            writes: [
              {
                path: repoPathOf("discipline-exceptions/file-carve-outs/cd-19.json"),
                effect: "written",
              },
              { path: repoPathOf("discipline-exceptions.json"), effect: "removed" },
            ],
          },
        },
      }),
    ).toEqual({
      code: 0,
      text: "discipline-exceptions/file-carve-outs/cd-19.json written\ndiscipline-exceptions.json removed\n",
    });
  });

  it.each([
    {
      split: { effect: "already-split", path: repoPathOf("discipline-exceptions") },
      text: "discipline-exceptions already holds the records split: nothing to split\n",
    },
    {
      split: { effect: "no-records", path: repoPathOf("discipline-exceptions.json") },
      text: "discipline-exceptions.json holds no records: nothing to split\n",
    },
  ] as const)(
    "prints one line and exits 0 when there is nothing to split: $text",
    ({ split, text }) => {
      expect(splitRecordsCommandOutcome({ result: { outcome: "ok", value: split } })).toEqual({
        code: 0,
        text,
      });
    },
  );

  it("prints the load failure and exits 2 when the records cannot be split", () => {
    expect(
      splitRecordsCommandOutcome({
        result: {
          outcome: "failed",
          error: {
            kind: "records-unsplittable",
            path: "discipline-exceptions.json",
            detail: "exceptions[1] names no discipline",
          },
        },
      }),
    ).toEqual({
      code: 2,
      text: "load failure: records-unsplittable discipline-exceptions.json exceptions[1] names no discipline\n",
    });
  });
});
