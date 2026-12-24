import type { ForfeitureJudgement } from "../../domain/records/answering/answering.ts";
import type { CheckTotal } from "../../domain/records/answering/check-totals.ts";
import { filterCountedTotals } from "../../domain/records/answering/counted-checks.ts";
import type { PlannedAssessment } from "../run/planned-assessment.ts";

export const mapAssessmentToRecording = (assessment: PlannedAssessment): PlannedAssessment =>
  assessment.forfeiture === "no-new-findings"
    ? { forfeiture: "no-new-findings" }
    : { forfeiture: "elsewhere" };

export const mapReportToHeldTotals = (request: {
  readonly report: ForfeitureJudgement;
  readonly assessment: PlannedAssessment;
}): readonly CheckTotal[] => {
  const { report, assessment } = request;
  if (report.judged !== "counted-debt" || assessment.forfeiture !== "no-new-findings") return [];
  return assessment.counted === undefined
    ? report.checkTotals
    : filterCountedTotals({ counted: assessment.counted, totals: report.checkTotals });
};
