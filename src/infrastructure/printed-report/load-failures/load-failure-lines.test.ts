import { assert, describe, expect, it } from "vitest";

import type { RunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { runLoadFailureLine } from "./load-failure-lines.ts";

type LineRow = {
  readonly name: string;
  readonly failure: RunLoadFailure;
  readonly line: string;
};

const UPGRADE_COMMAND =
  "node /work/shop/node_modules/@hailstails/hone/src/hone.js upgrade --repo /work/shop";

const HONE_RECORDS_DEBT_CLAIMED_TYPE_JSON = "hone-records/debt/claimed type.json";

const SRC_A_TS = "src/a.ts";

const LOAD_FAILURE_FILES = [HONE_RECORDS_DEBT_CLAIMED_TYPE_JSON, SRC_A_TS] as const;

const createLoadFailurePaths = (paths: readonly RepoPath[]) => {
  const [claimedTypeJson, aTs] = paths;
  return { claimedTypeJson, aTs };
};

describe("runLoadFailureLine", () => {
  it.each<LineRow>([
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
      line: `load failure: upgrade-needed disciplines.json: this is a version 1 file; run ${UPGRADE_COMMAND}, which rewrites every version 1 file as version 2, and commit what it writes`,
    },
  ])("prints $name", ({ failure, line }) => {
    const printed = runLoadFailureLine({ failure, upgradeCommand: UPGRADE_COMMAND });

    expect(printed).toBe(line);
  });

  it.each([
    {
      name: "a records failure",
      failureOver: (paths: { readonly claimedTypeJson: RepoPath }): RunLoadFailure => ({
        context: "records",
        failure: {
          kind: "records-documents",
          refusals: [{ kind: "not-a-records-file", file: paths.claimedTypeJson }],
        },
      }),
      line: 'load failure: records-refused "hone-records/debt/claimed type.json" not-a-records-file',
    },
    {
      name: "an engines failure, its detail put on one line",
      failureOver: (paths: { readonly aTs: RepoPath }): RunLoadFailure => ({
        context: "engines",
        failure: {
          kind: "engine-failed",
          engine: "walker",
          failure: {
            kind: "file-unparseable",
            file: paths.aTs,
            detail: "line 1\nline 2",
          },
        },
      }),
      line: "load failure: engine-failed walker file-unparseable src/a.ts line 1\\nline 2",
    },
  ] as const)("prints $name", ({ failureOver, line }) => {
    const built = everyOk({ entries: LOAD_FAILURE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const failure = failureOver(createLoadFailurePaths(built.value));

    const printed = runLoadFailureLine({ failure, upgradeCommand: UPGRADE_COMMAND });

    expect(printed).toBe(line);
  });
});
