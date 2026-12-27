import type { VersionOneSelectionFailure } from "../../../domain/report/upgrade/version-one-load-failure.ts";
import {
  type FailureFieldsTable,
  mapFailureToFields,
} from "../load-failures/failure-fields-table.ts";

const ENGINE_NOT_ALLOWED = "engine-not-allowed";

const CHECK_MISSING = "check-missing";

const VERSION_ONE_SELECTION_FIELDS: FailureFieldsTable<VersionOneSelectionFailure> = {
  "mechanism-not-allowed": ({ failure }) => [
    ENGINE_NOT_ALLOWED,
    failure.address,
    `${failure.mechanism}:`,
    "the rule set does not run that check on that engine, though its catalogue says it does; list the check with an engine its rule set runs it on, or correct the rule set",
  ],
  "piece-missing": ({ failure }) => [CHECK_MISSING, failure.address, failure.mechanism],
};

export const mapVersionOneSelectionFailureToFields = (request: {
  readonly failure: VersionOneSelectionFailure;
}): readonly string[] =>
  mapFailureToFields({ table: VERSION_ONE_SELECTION_FIELDS, wording: request });
