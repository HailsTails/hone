import type { RunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import { mapRunLoadFailureToLines } from "../../printed-report/load-failures/load-failure-lines.ts";
import type { CommandOutcome } from "../outcomes/command-outcome.ts";

const LOAD_FAILURE_CODE = 2;

export const mapRunLoadFailureToOutcome = (request: {
  readonly failure: RunLoadFailure;
  readonly upgradeCommand: string | undefined;
}): CommandOutcome => ({
  code: LOAD_FAILURE_CODE,
  text: mapRunLoadFailureToLines(request)
    .map((line) => `${line}\n`)
    .join(""),
});
