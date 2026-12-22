import type { ProofRuns, ProofRunSources } from "../../application/ports/upgrade/proof-runs.ts";
import { mapRunReportToFailingLines } from "../printed-report/run-report-text.ts";

export const createProofRuns = (request: ProofRunSources): ProofRuns => ({
  versionOne: async () => {
    const run = await request.versionOne();
    return run.outcome === "failed"
      ? { outcome: "failed", error: { kind: "load-failed", failure: run.error } }
      : run;
  },
  versionTwo: async (proofWritten) => {
    const run = await request.versionTwo(proofWritten);
    return run.outcome === "failed"
      ? { outcome: "failed", error: { kind: "run-load-failed", failure: run.error } }
      : {
          outcome: "ok",
          value: {
            report: run.value.report,
            failing: mapRunReportToFailingLines({
              ...request.pointers,
              report: run.value.report,
              content: run.value.content,
              engines: run.value.engines,
            }),
          },
        };
  },
});
