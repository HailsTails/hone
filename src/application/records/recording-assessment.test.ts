import { describe, expect, it } from "vitest";

import type { CheckTotal } from "../../domain/records/answering/check-totals.ts";
import type { CountedChecks } from "../../domain/records/answering/counted-checks.ts";
import type { PlannedAssessment } from "../run/planned-assessment.ts";
import { mapAssessmentToRecording, mapReportToHeldTotals } from "./recording-assessment.ts";

const LOOPS_COUNTED: CountedChecks = {
  checks: new Set(["loop-keyword#loops"]),
  symptoms: new Set(),
};

const LOOPS_TOTAL: CheckTotal = {
  check: "loop-keyword#loops",
  landing: 1,
  observed: 2,
  files: [],
};

const CASTS_TOTAL: CheckTotal = { ...LOOPS_TOTAL, check: "claimed-type#casts" };

describe("mapAssessmentToRecording", () => {
  it.each<{ readonly planned: PlannedAssessment; readonly recording: PlannedAssessment }>([
    { planned: { forfeiture: "this-run" }, recording: { forfeiture: "elsewhere" } },
    { planned: { forfeiture: "elsewhere" }, recording: { forfeiture: "elsewhere" } },
    { planned: { forfeiture: "no-new-findings" }, recording: { forfeiture: "no-new-findings" } },
    {
      planned: { forfeiture: "no-new-findings", counted: LOOPS_COUNTED },
      recording: { forfeiture: "no-new-findings" },
    },
  ])(
    "keeps every debt in force to be counted, planning $planned as $recording",
    ({ planned, recording }) => {
      const assessment = mapAssessmentToRecording(planned);

      expect(assessment).toEqual(recording);
    },
  );
});

describe("mapReportToHeldTotals", () => {
  it.each<{
    readonly name: string;
    readonly assessment: PlannedAssessment;
    readonly held: readonly CheckTotal[];
  }>([
    {
      name: "every check's total when every check is held to its count",
      assessment: { forfeiture: "no-new-findings" },
      held: [LOOPS_TOTAL, CASTS_TOTAL],
    },
    {
      name: "only the totals of the checks held to their count when others pay on touch",
      assessment: { forfeiture: "no-new-findings", counted: LOOPS_COUNTED },
      held: [LOOPS_TOTAL],
    },
  ])("gives $name", ({ assessment, held }) => {
    const totals = mapReportToHeldTotals({
      assessment,
      report: {
        judged: "counted-debt",
        debtComparison: { revision: undefined, issues: [] },
        checkTotals: [LOOPS_TOTAL, CASTS_TOTAL],
      },
    });

    expect(totals).toEqual(held);
  });

  it("gives no total for a run that compared no counts", () => {
    const totals = mapReportToHeldTotals({
      assessment: { forfeiture: "elsewhere" },
      report: { judged: "touched-debt" },
    });

    expect(totals).toEqual([]);
  });
});
