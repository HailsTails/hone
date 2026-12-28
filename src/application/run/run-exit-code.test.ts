import { assert, describe, expect, it } from "vitest";

import { createFindingCounts } from "../../domain/records/answering/finding-counts.ts";
import type { RunReport } from "../../domain/report/run-report.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { mapRunReportToExitCode } from "./run-exit-code.ts";

const EMPTY_REPORT: RunReport = {
  judged: "touched-debt",
  "nested-repositories": [],
  "not-in-git": [],
  excluded: [],
  fixtures: [],
  "not-adopted": [],
  "not-run": [],
  "left-to-review": [],
  editions: [],
  forfeitures: [],
  findings: [],
  answered: [],
  held: [],
  available: [],
  stale: [],
  unjudged: [],
  forfeited: [],
  unrecorded: [],
  debtCounts: [],
  debtFindingCounts: createFindingCounts({ findings: [] }),
  misnamed: [],
  paid: [],
  refused: [],
  unmeasured: [],
  "projection-problems": [],
  assessment: [],
  "settings-notes": [],
  "record-notes": [],
  carried: [],
  symptoms: [],
};

describe("mapRunReportToExitCode", () => {
  it("exits 0 for a run that passes", () => {
    const report = EMPTY_REPORT;

    const code = mapRunReportToExitCode({ report });

    expect(code).toBe(0);
  });

  it("exits 1 for a run that fails", () => {
    const dependencyRecordsFile = createRepoPath("hone-records/dependency-records.json");
    assert(dependencyRecordsFile.outcome === "ok");
    const report: RunReport = {
      ...EMPTY_REPORT,
      refused: [
        {
          place: { file: dependencyRecordsFile.value, index: 0 },
          refusals: [{ kind: "carried-changed-since-base" }],
        },
      ],
    };

    const code = mapRunReportToExitCode({ report });

    expect(code).toBe(1);
  });
});
