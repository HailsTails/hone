import type { UpgradeLoadFailure } from "../../../domain/report/upgrade/version-one-load-failure.ts";
import { mapUpgradeLoadFailureToText } from "../../printed-report/upgrade/upgrade-load-failure-text.ts";
import type { ShownRequest } from "../installation/shown-path.ts";
import { type CommandOutcome, LOAD_FAILURE_CODE } from "../outcomes/command-outcome.ts";
import { mapUpgradeLoadFailureToShown } from "./shown-upgrade-failure.ts";

export const mapUpgradeLoadFailureToOutcome = (request: {
  readonly failure: UpgradeLoadFailure;
  readonly shown: ShownRequest;
}): CommandOutcome => ({
  code: LOAD_FAILURE_CODE,
  text: mapUpgradeLoadFailureToText({
    failure: mapUpgradeLoadFailureToShown({ ...request.shown, failure: request.failure }),
  }),
});
