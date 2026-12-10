import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import {
  mapLinesToOutcome,
  mapRecordCommandToOutcome,
  splitRecordsCommandOutcome,
} from "./record-command-outcomes.ts";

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

describe("mapLinesToOutcome", () => {
  it("prints each line on its own and exits 0", () => {
    const lines = ["claimed-type removed src/a.ts: stale", "hone.eslint.mjs written"];

    const outcome = mapLinesToOutcome({ lines });

    expect(outcome).toEqual({
      code: 0,
      text: "claimed-type removed src/a.ts: stale\nhone.eslint.mjs written\n",
    });
  });
});

describe("mapRecordCommandToOutcome", () => {
  it("prints the command's lines alone and exits 0 when it changed no record", () => {
    const lines = ["base: ba5eba5e (branch point with origin/main)"];

    const outcome = mapRecordCommandToOutcome({
      lines,
      projection: { step: "not-needed" },
      projectCommand: "hone project --repo .",
      upgradeCommand: undefined,
    });

    expect(outcome).toEqual({
      code: 0,
      text: "base: ba5eba5e (branch point with origin/main)\n",
    });
  });

  it("prints the command's lines, then each projection file written or removed, leaving out the unchanged ones, and exits 0", () => {
    const lines = ["claimed-type#cast-expressions recorded src/a.ts"];
    const paths = everyOk({
      entries: [
        "hone.eslint.mjs",
        "hone.eslint.checks.mjs",
        "packages/shop/hone.eslint.mjs",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [projection, checks, slice] = paths.value;

    const outcome = mapRecordCommandToOutcome({
      lines,
      projection: {
        step: "projected",
        writes: [
          { path: projection, effect: "written" },
          { path: checks, effect: "unchanged" },
          { path: slice, effect: "removed" },
        ],
      },
      projectCommand: "hone project --repo .",
      upgradeCommand: undefined,
    });

    expect(outcome).toEqual({
      code: 0,
      text: "claimed-type#cast-expressions recorded src/a.ts\nhone.eslint.mjs written\npackages/shop/hone.eslint.mjs removed\n",
    });
  });

  it("prints the command's lines, says the records are written but the projection is not, then the projection's failure, and exits with the failure's code", () => {
    const lines = ["claimed-type#cast-expressions recorded src/a.ts"];

    const outcome = mapRecordCommandToOutcome({
      lines,
      projection: {
        step: "failed",
        failure: { context: "shared", failure: { kind: "config-absent", repo: "/repo" } },
      },
      projectCommand: "hone project --repo .",
      upgradeCommand: undefined,
    });

    expect(outcome).toEqual({
      code: 2,
      text: "claimed-type#cast-expressions recorded src/a.ts\nthe records above are written, but writing the projection failed: run hone project --repo . once the failure below is fixed\nload failure: config-absent /repo holds no hone.config.json; give the folder that holds it, usually the repository root\n",
    });
  });
});
