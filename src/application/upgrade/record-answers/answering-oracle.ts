import { applyGovernance } from "../../../domain/records/upgrade/discipline-exceptions/governance.ts";
import type { VersionOneContent } from "../../../domain/records/upgrade/version-one-clauses.ts";
import type { EnginePass } from "../../ports/upgrade/engine-pass.ts";
import type { RecordAnswerOracle } from "../../ports/upgrade/record-answer-oracle.ts";
import { createRecordAnswers } from "./record-answers.ts";

export const createAnsweringOracle = (request: {
  readonly enginePass: EnginePass;
  readonly versionOne: Pick<VersionOneContent, "clauses" | "clauseChecks">;
}): RecordAnswerOracle => ({
  answer: async ({ records }) => {
    const pass = await request.enginePass.findingsFor({ records });
    if (pass.outcome === "failed") {
      return pass;
    }
    const governed = applyGovernance({
      findings: pass.value.findings,
      records,
      touched: { measured: "no", base: { state: "not-given" } },
      runs: pass.value.runs,
    });
    return createRecordAnswers({
      records,
      governed,
      runs: pass.value.runs,
      versionOne: request.versionOne,
    });
  },
});
