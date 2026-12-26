import type { RunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import { mapRunLoadFailureToLines } from "../../printed-report/load-failures/load-failure-lines.ts";
import { mapRunLoadFailureToShown } from "../installation/shown-failure.ts";
import type { ShownRequest } from "../installation/shown-path.ts";
import type { CommandOutcome } from "../outcomes/command-outcome.ts";

const LOAD_FAILURE_CODE = 2;

export const mapRunLoadFailureToOutcome = (request: {
  readonly failure: RunLoadFailure;
  readonly upgradeCommand: string | undefined;
  readonly shown: ShownRequest;
}): CommandOutcome => ({
  code: LOAD_FAILURE_CODE,
  text: mapRunLoadFailureToLines({
    failure: mapRunLoadFailureToShown({ ...request.shown, failure: request.failure }),
    upgradeCommand: request.upgradeCommand,
  })
    .map((line) => `${line}\n`)
    .join(""),
});
