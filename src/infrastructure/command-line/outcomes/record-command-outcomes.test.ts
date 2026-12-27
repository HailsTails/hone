import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { CommandOutcome } from "./command-outcome.ts";
import {
  mapLinesToOutcome,
  mapRecordCommandToOutcome,
  mapSettingsFileWriteToOutcome,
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

      const outcome = splitRecordsCommandOutcome({
        result: { outcome: "ok", value: { effect, path: folder.value } },
      });

      expect(outcome).toEqual({ code: 0, text: expect.stringMatching(text) });
    },
  );

  it("words a folder already split apart from a file holding no records", () => {
    const folder = createRepoPath("discipline-exceptions");
    assert(folder.outcome === "ok");

    const alreadySplit = splitRecordsCommandOutcome({
      result: { outcome: "ok", value: { effect: "already-split", path: folder.value } },
    });
    const noRecords = splitRecordsCommandOutcome({
      result: { outcome: "ok", value: { effect: "no-records", path: folder.value } },
    });

    expect(alreadySplit.text).not.toBe(noRecords.text);
  });

  it("prints the load failure and exits 2 when the records cannot be split", () => {
    const outcome = splitRecordsCommandOutcome({
      result: {
        outcome: "failed",
        error: {
          kind: "records-unsplittable",
          path: "discipline-exceptions.json",
          fault: { kind: "keys-without-place", keys: ["notes"] },
        },
      },
    });

    expect(outcome).toEqual({
      code: 2,
      text: expect.stringMatching(
        /^load failure: records-unsplittable discipline-exceptions\.json [^\n]*"notes"[^\n]*\n$/u,
      ),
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

  it("prints the command's lines, the project command still to run, then the projection's failure, and exits with the failure's code", () => {
    const lines = ["claimed-type#cast-expressions recorded src/a.ts"];

    const outcome = mapRecordCommandToOutcome({
      lines,
      projection: {
        step: "failed",
        failure: { context: "settings", failure: { kind: "config-absent", repo: "/repo" } },
      },
      projectCommand: "hone project --repo .",
      upgradeCommand: undefined,
    });

    expect(outcome).toEqual({
      code: 2,
      text: expect.stringMatching(
        /^claimed-type#cast-expressions recorded src\/a\.ts\n.*\bhone project --repo \..*\nload failure: config-absent \/repo\b.*\bhone\.config\.json\b.*\n$/u,
      ),
    });
  });
});

describe("mapSettingsFileWriteToOutcome", () => {
  it("keeps the command's outcome when the settings file was written", () => {
    const outcome: CommandOutcome = {
      code: 0,
      text: "claimed-type#cast-expressions pruned src/a.ts\n",
    };

    const printed = mapSettingsFileWriteToOutcome({
      outcome,
      settingsFile: { written: "written" },
      upgradeCommand: undefined,
    });

    expect(printed).toEqual({ code: 0, text: "claimed-type#cast-expressions pruned src/a.ts\n" });
  });

  it("prints the command's lines, then the settings file's write failure, and exits 2", () => {
    const outcome: CommandOutcome = {
      code: 0,
      text: "claimed-type#cast-expressions pruned src/a.ts\n",
    };

    const printed = mapSettingsFileWriteToOutcome({
      outcome,
      settingsFile: {
        written: "failed",
        failure: { kind: "file-unwritable", path: "/repo/hone.config.json", detail: "EACCES" },
      },
      upgradeCommand: undefined,
    });

    expect(printed).toEqual({
      code: 2,
      text: expect.stringMatching(
        /^claimed-type#cast-expressions pruned src\/a\.ts\nload failure: file-unwritable \/repo\/hone\.config\.json\b.*\bEACCES\b.*\n$/su,
      ),
    });
  });
});
