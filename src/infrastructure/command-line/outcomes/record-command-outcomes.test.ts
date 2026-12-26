import { assert, describe, expect, it } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { createPathPort } from "../../node/path-port.ts";
import { UNLINKED } from "../installation/package-link.ts";
import type { CommandOutcome } from "./command-outcome.ts";
import {
  mapLinesToOutcome,
  mapRecordCommandToOutcome,
  mapSettingsFileWriteToOutcome,
  splitRecordsCommandOutcome,
} from "./record-command-outcomes.ts";

const POSIX = createPathPort({ flavour: "posix", workingDirectory: () => "/work" });

const UNPLACED = { path: POSIX, repoRoot: undefined, link: UNLINKED };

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

      const outcome = splitRecordsCommandOutcome({
        split: { effect, path: folder.value },
      });

      expect(outcome).toEqual({ code: 0, text: expect.stringMatching(text) });
    },
  );

  it("words a folder already split apart from a file holding no records", () => {
    const folder = createRepoPath("discipline-exceptions");
    assert(folder.outcome === "ok");

    const alreadySplit = splitRecordsCommandOutcome({
      split: { effect: "already-split", path: folder.value },
    });
    const noRecords = splitRecordsCommandOutcome({
      split: { effect: "no-records", path: folder.value },
    });

    expect(alreadySplit.text).not.toBe(noRecords.text);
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
      shown: UNPLACED,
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
      shown: UNPLACED,
    });

    expect(outcome).toEqual({
      code: 0,
      text: "claimed-type#cast-expressions recorded src/a.ts\nhone.eslint.mjs written\npackages/shop/hone.eslint.mjs removed\n",
    });
  });

  it("prints the command's lines, the project command still to run, then the projection's failure from the repository, and exits with the failure's code", () => {
    const lines = ["claimed-type#cast-expressions recorded src/a.ts"];
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");

    const outcome = mapRecordCommandToOutcome({
      lines,
      projection: {
        step: "failed",
        failure: {
          context: "shared",
          failure: { kind: "file-unwritable", path: "/repo/hone.eslint.mjs", detail: "EACCES" },
        },
      },
      projectCommand: "hone project --repo .",
      upgradeCommand: undefined,
      shown: { path: POSIX, repoRoot: repoRoot.value, link: UNLINKED },
    });

    expect(outcome).toEqual({
      code: 2,
      text: expect.stringMatching(
        /^claimed-type#cast-expressions recorded src\/a\.ts\n.*\bhone project --repo \..*\nload failure: file-unwritable hone\.eslint\.mjs EACCES\n$/u,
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
      shown: UNPLACED,
    });

    expect(printed).toEqual({ code: 0, text: "claimed-type#cast-expressions pruned src/a.ts\n" });
  });

  it("prints the command's lines, then the settings file's write failure from the repository, and exits 2", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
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
      shown: { path: POSIX, repoRoot: repoRoot.value, link: UNLINKED },
    });

    expect(printed).toEqual({
      code: 2,
      text: expect.stringMatching(
        /^claimed-type#cast-expressions pruned src\/a\.ts\nload failure: file-unwritable hone\.config\.json EACCES\n$/su,
      ),
    });
  });
});
