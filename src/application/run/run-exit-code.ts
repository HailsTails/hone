import { runVerdictOf } from "../../domain/report/report-sections.ts";
import type { RunReport } from "../../domain/report/run-report.ts";

export const mapRunReportToExitCode = (request: { readonly report: RunReport }): 0 | 1 =>
  runVerdictOf(request) === "pass" ? 0 : 1;
