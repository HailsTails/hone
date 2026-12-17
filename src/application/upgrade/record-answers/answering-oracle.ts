import { applyGovernance } from "../../../domain/records/discipline-exceptions/governance.ts";
import type { UpgradeContent } from "../../../domain/records/upgrade/upgrade-content.ts";
import type { EnginePass } from "../../ports/upgrade/engine-pass.ts";
import type { RecordAnswerOracle } from "../../ports/upgrade/record-answer-oracle.ts";
import { createRecordAnswers } from "./record-answers.ts";

export const createAnsweringOracle = (request: {
  readonly enginePass: EnginePass;
  readonly upgradeContent: Pick<UpgradeContent, "catalogues" | "clauseChecks">;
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
      upgradeContent: request.upgradeContent,
    });
  },
});
