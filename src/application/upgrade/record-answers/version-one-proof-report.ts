import type {
  ExceptionReading,
  ExceptionRecord,
} from "../../../domain/records/upgrade/discipline-exceptions/exception-record.ts";
import { applyGovernance } from "../../../domain/records/upgrade/discipline-exceptions/governance.ts";
import type { CheckReport } from "../../../domain/report/upgrade/check-report.ts";
import type { TouchedSet } from "../../../domain/repository/touched-set.ts";
import type { Result } from "../../../domain/result.ts";
import type { SelectionReading } from "../../../domain/settings/upgrade/selection/selection.ts";
import type { EnginePass } from "../../ports/upgrade/engine-pass.ts";
import type { VersionOneProofFailure } from "../../ports/upgrade/proof-runs.ts";

type ProofInput = {
  readonly selection: SelectionReading;
  readonly exceptions: ExceptionReading;
  readonly touched: TouchedSet;
  readonly assessment: CheckReport["assessment"];
  readonly unmeasured: CheckReport["unmeasured"];
};

export const createVersionOneProofReport = async (
  request: ProofInput & {
    readonly pass: EnginePass;
  },
): Promise<Result<CheckReport, VersionOneProofFailure>> => {
  const records: readonly ExceptionRecord[] = request.exceptions.records;
  const engine = await request.pass.findingsFor({ records });
  if (engine.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "pass-failed", failure: engine.error },
    };
  }
  const governed = applyGovernance({ ...engine.value, records, touched: request.touched });
  return {
    outcome: "ok",
    value: {
      ...governed,
      excluded: request.selection.excluded,
      notAdopted: request.selection.selection.notAdopted,
      notRun: request.selection.selection.notRun,
      editions: request.selection.selection.editions,
      uncovered: request.selection.selection.uncovered,
      invalidRecords: request.exceptions.invalid,
      unmeasured: request.unmeasured,
      projectionProblems: [],
      assessment: request.assessment,
    },
  };
};
