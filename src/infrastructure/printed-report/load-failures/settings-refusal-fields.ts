import type { CheckSettingsListing } from "../../../domain/settings/check-choices.ts";
import { SETTINGS_FILE_NAME } from "../../../domain/settings/settings-file.ts";
import type { SettingsRefusal } from "../../../domain/settings/settings-refusal.ts";
import { BASE_REVISION_OPTION, TARGET_OPTION } from "../../command-line/arguments/command-line.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";

const ONE_RULE_TODAY = "these checks are one rule today, so they";

const LISTED_TO_RUN = "checkSettings gives settings only to a check listed to run";

const settingsListingRepair = (request: { readonly listing: CheckSettingsListing }): string =>
  request.listing === "unlisted"
    ? "list it under checks or remove its settings"
    : "run it or remove its settings";

const SETTINGS_REFUSAL_FIELDS: FailureFieldsTable<SettingsRefusal, object> = {
  "unknown-check": ({ failure }) => [failure.kind, failure.address],
  "review-only-listed": ({ failure }) => [
    failure.kind,
    `${failure.address}:`,
    "a check enforced by review has no engine and is left out of checks; remove it",
  ],
  "duplicate-check": ({ failure }) => [
    failure.kind,
    failure.key,
    failure.address,
    failure.prefixedAddress,
  ],
  "engine-not-allowed": ({ failure }) => [
    failure.kind,
    failure.address,
    `${failure.engine}:`,
    `it runs on ${failure.engines.join(" or ")}; list it with one of those`,
  ],
  "checks-run-together": ({ failure }) => [
    failure.kind,
    failure.address,
    `${failure.others.join(" ")}:`,
    `${ONE_RULE_TODAY} run together; list each of them as ${failure.address} is listed`,
  ],
  "check-settings-refused": ({ failure }) => [
    failure.kind,
    failure.address,
    `${failure.listing}:`,
    `${LISTED_TO_RUN}; ${settingsListingRepair(failure)}`,
  ],
  "forfeiture-override-refused": ({ failure }) => [
    failure.kind,
    failure.address,
    `${failure.listing}:`,
    `forfeitureOverrides sets the forfeiture only of a check listed to run; ${
      failure.listing === "unlisted"
        ? "list it under checks or remove it from forfeitureOverrides"
        : "run it or remove it from forfeitureOverrides"
    }`,
  ],
  "check-settings-differ": ({ failure }) => [
    failure.kind,
    failure.address,
    `${failure.other}:`,
    `${ONE_RULE_TODAY} take one set of settings; give them the same settings`,
  ],
  "convention-undeclared": ({ failure }) => [
    failure.kind,
    failure.address,
    `${failure.key}:`,
    `the check reads ${failure.key}, which ${SETTINGS_FILE_NAME} does not declare; declare ${failure.key}, or list the check as not-adopted`,
  ],
  "landing-revision-required": ({ failure }) => [
    failure.kind,
    `no-new-findings holds debt to its count at the landing commit; give ${TARGET_OPTION.name} the branch this change lands on, such as origin/main, in place of any ${BASE_REVISION_OPTION.name}`,
  ],
};

export const mapSettingsRefusalToFields = (request: {
  readonly failure: SettingsRefusal;
}): readonly string[] => mapFailureToFields({ table: SETTINGS_REFUSAL_FIELDS, wording: request });
