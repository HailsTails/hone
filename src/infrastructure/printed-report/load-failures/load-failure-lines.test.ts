import { assert, describe, expect, it } from "vitest";

import type { RunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { runLoadFailureLine } from "./load-failure-lines.ts";

type LineRow = {
  readonly name: string;
  readonly failure: RunLoadFailure;
  readonly line: string;
};

const UPGRADE_COMMAND =
  "node /work/shop/node_modules/@hailstails/hone/src/hone.js upgrade --repo /work/shop";

describe("runLoadFailureLine", () => {
  it.each<LineRow>([
    {
      name: "a refused base",
      failure: {
        context: "change",
        failure: { kind: "default-branch-unreadable", remote: "origin" },
      },
      line: "load failure: default-branch-unreadable refs/remotes/origin/HEAD is not a commit in this clone; fetch origin and run git remote set-head origin --auto, then push again",
    },
    {
      name: "a settings failure",
      failure: {
        context: "settings",
        failure: { kind: "unknown-check", address: "claimed-type#casts" },
      },
      line: "load failure: unknown-check claimed-type#casts",
    },
    {
      name: "a shared failure naming the upgrade command",
      failure: {
        context: "shared",
        failure: { kind: "upgrade-needed", path: "disciplines.json", outdated: "version-one-file" },
      },
      line: `load failure: upgrade-needed disciplines.json: this is a version 1 file; run ${UPGRADE_COMMAND}, which rewrites every version 1 file for this version, and commit what it writes`,
    },
  ])("prints $name", ({ failure, line }) => {
    const printed = runLoadFailureLine({ failure, upgradeCommand: UPGRADE_COMMAND });

    expect(printed).toBe(line);
  });

  it("prints a records failure", () => {
    const file = createRepoPath("hone-records/debt/claimed type.json");
    assert(file.outcome === "ok");
    const failure: RunLoadFailure = {
      context: "records",
      failure: {
        kind: "records-documents",
        refusals: [{ kind: "not-a-records-file", file: file.value }],
      },
    };

    const printed = runLoadFailureLine({ failure, upgradeCommand: UPGRADE_COMMAND });

    expect(printed).toBe(
      'load failure: records-refused "hone-records/debt/claimed type.json" not-a-records-file',
    );
  });

  it("prints an engines failure, its detail put on one line", () => {
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const failure: RunLoadFailure = {
      context: "engines",
      failure: {
        kind: "engine-failed",
        engine: "walker",
        failure: { kind: "file-unparseable", file: file.value, detail: "line 1\nline 2" },
      },
    };

    const printed = runLoadFailureLine({ failure, upgradeCommand: UPGRADE_COMMAND });

    expect(printed).toBe(
      "load failure: engine-failed walker file-unparseable src/a.ts line 1\\nline 2",
    );
  });
});
