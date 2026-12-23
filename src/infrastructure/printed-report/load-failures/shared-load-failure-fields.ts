import type { SharedLoadFailure } from "../../../domain/report/run-load-failure.ts";
import { projectionMissingLine, projectionProblemLine } from "../run-state-lines.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";
import { mapMalformedDetailToText } from "./malformed-detail-text.ts";
import { MEASUREMENT_FAULT_FIELDS } from "./measurement-fault-fields.ts";
import { mapUpgradeWordingToCommand, type UpgradeWording } from "./upgrade-wording.ts";

const ENGINE_NOT_ALLOWED = "engine-not-allowed";

const CHECK_MISSING = "check-missing";

const mapPathAndDetailToFields = (request: {
  readonly failure: { readonly kind: string; readonly path: string; readonly detail: string };
}): readonly string[] => [request.failure.kind, request.failure.path, request.failure.detail];

const SHARED_LOAD_FAILURE_FIELDS: FailureFieldsTable<SharedLoadFailure, UpgradeWording> = {
  ...MEASUREMENT_FAULT_FIELDS,
  "file-unreadable": mapPathAndDetailToFields,
  "file-malformed": ({ failure }) => [
    failure.kind,
    failure.path,
    mapMalformedDetailToText(failure),
  ],
  "file-unwritable": mapPathAndDetailToFields,
  "file-unremovable": ({ failure }) => [
    failure.kind,
    failure.file,
    "could not remove the projection file:",
    failure.detail,
  ],
  "unsupported-version": ({ failure }) => [
    failure.kind,
    failure.path,
    String(JSON.stringify(failure.found)),
  ],
  "mechanism-not-allowed": ({ failure }) => [
    ENGINE_NOT_ALLOWED,
    failure.address,
    `${failure.mechanism}:`,
    "the rule set does not run that check on that engine, though its catalogue says it does; list the check with an engine its rule set runs it on, or correct the rule set",
  ],
  "piece-missing": ({ failure }) => [CHECK_MISSING, failure.address, failure.mechanism],
  "projection-stale": ({ failure }) => [
    failure.kind,
    "scope" in failure.problem
      ? projectionProblemLine({ ...failure, problem: failure.problem })
      : projectionMissingLine({ ...failure, unmeasured: failure.problem }),
  ],
  "item-facts-in-page": (request) => [
    request.failure.kind,
    `${request.failure.path}:`,
    `this item holds its facts in a fenced json block, the layout before 3.0; run ${mapUpgradeWordingToCommand(request)}, which moves them into a .json file beside the page, and commit what it writes`,
  ],
};

export const mapSharedLoadFailureToFields = (request: {
  readonly failure: SharedLoadFailure;
  readonly upgradeCommand: string | undefined;
}): readonly string[] =>
  mapFailureToFields({ table: SHARED_LOAD_FAILURE_FIELDS, wording: request });
