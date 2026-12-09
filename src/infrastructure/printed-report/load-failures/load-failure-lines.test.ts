import { describe, expect, it } from "vitest";

import type { RunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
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
      name: "a records failure",
      failure: {
        context: "records",
        failure: {
          kind: "records-documents",
          refusals: [
            { kind: "not-a-records-file", file: repoPathOf("hone-records/debt/claimed type.json") },
          ],
        },
      },
      line: 'load failure: records-refused "hone-records/debt/claimed type.json" not-a-records-file',
    },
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
      name: "an engines failure, its detail put on one line",
      failure: {
        context: "engines",
        failure: {
          kind: "engine-failed",
          engine: "walker",
          failure: {
            kind: "file-unparseable",
            file: repoPathOf("src/a.ts"),
            detail: "line 1\nline 2",
          },
        },
      },
      line: "load failure: engine-failed walker file-unparseable src/a.ts line 1\\nline 2",
    },
    {
      name: "a shared failure naming the upgrade command",
      failure: {
        context: "shared",
        failure: { kind: "upgrade-needed", path: "disciplines.json", outdated: "version-one-file" },
      },
      line: `load failure: upgrade-needed disciplines.json: this is a version 1 file; run ${UPGRADE_COMMAND}, which rewrites every version 1 file for this version, and commit what it writes. Run it from the folder you passed to --repo.`,
    },
  ])("prints $name", ({ failure, line }) => {
    const printed = runLoadFailureLine({ failure, upgradeCommand: UPGRADE_COMMAND });

    expect(printed).toBe(line);
  });
});
