import type { RunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import { runLoadFailureLine } from "../../printed-report/load-failures/load-failure-lines.ts";
import { UPGRADE_REMEDY_COMMAND } from "../arguments/tool-invocations.ts";
import type { CommandOutcome } from "../outcomes/command-outcome.ts";

const LOAD_FAILURE_CODE = 2;

export const mapRunLoadFailureToOutcome = (request: {
  readonly failure: RunLoadFailure;
}): CommandOutcome => ({
  code: LOAD_FAILURE_CODE,
  text: `${runLoadFailureLine({ failure: request.failure, upgradeCommand: UPGRADE_REMEDY_COMMAND })}\n`,
});
