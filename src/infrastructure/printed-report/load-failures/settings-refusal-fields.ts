import type { OutdatedForm } from "../../../domain/settings/settings-file-failure.ts";
import { SETTINGS_FILE_NAME } from "../../../domain/settings/settings-file.ts";
import type { SettingsRefusal } from "../../../domain/settings/settings-refusal.ts";
import { VERSION_ONE_SETTINGS_FILE_NAME } from "../../../domain/settings/upgrade/version-one-file-names.ts";
import { BASE_REVISION_OPTION, TARGET_OPTION } from "../../command-line/arguments/command-line.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";
import { type ListingRepair, mapListingToRepair } from "./listing-repair.ts";
import { mapUpgradeWordingToCommand, type UpgradeWording } from "./upgrade-wording.ts";

const ONE_RULE_TODAY = "these checks are one rule today, so they";

const LISTED_TO_RUN = "checkSettings gives settings only to a check listed to run";

const REPAIR_TEXT: { readonly [Repair in ListingRepair]: string } = {
  "list-the-check": "list it under checks",
  "run-the-check": "run it",
};

const mapOutdatedFormToText = (
  request: UpgradeWording & { readonly outdated: OutdatedForm },
): string => {
  switch (request.outdated) {
    case "version-one-file":
      return `this is a version 1 file; run ${mapUpgradeWordingToCommand(request)}, which rewrites every version 1 file for this version, and commit what it writes`;
    case "layers-object-form":
      return `layers is in its earlier form, an object of three folder lists; run ${mapUpgradeWordingToCommand(request)}, which rewrites it as an ordered list of named layers, and commit what it writes`;
  }
};

const SETTINGS_REFUSAL_FIELDS: FailureFieldsTable<SettingsRefusal, UpgradeWording> = {
  "reserved-rule-set-name": ({ failure }) => [failure.kind, failure.name],
  "rule-set-name-collision": ({ failure }) => [failure.kind, failure.name, failure.other],
  "config-absent": ({ failure }) => [
    failure.kind,
    failure.repo,
    `holds no ${SETTINGS_FILE_NAME}; give the folder that holds it, usually the repository root`,
  ],
  "settings-in-both-versions": ({ failure }) => [
    failure.kind,
    `${failure.repo}:`,
    `it holds both ${VERSION_ONE_SETTINGS_FILE_NAME} and ${SETTINGS_FILE_NAME}; keep the one this repository runs on and remove the other`,
  ],
  "upgrade-needed": (request) => [
    request.failure.kind,
    `${request.failure.path}:`,
    mapOutdatedFormToText({ ...request, outdated: request.failure.outdated }),
  ],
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
    `${LISTED_TO_RUN}; ${REPAIR_TEXT[mapListingToRepair(failure)]} or remove its settings`,
  ],
  "forfeiture-override-refused": ({ failure }) => [
    failure.kind,
    failure.address,
    `${failure.listing}:`,
    `forfeitureOverrides sets the forfeiture only of a check listed to run; ${REPAIR_TEXT[mapListingToRepair(failure)]} or remove it from forfeitureOverrides`,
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
    `the check reads ${failure.key}, and ${SETTINGS_FILE_NAME} lists none; list at least one under ${failure.key}, or list the check as not-adopted`,
  ],
  "vendored-folder-excluded": ({ failure }) => [
    failure.kind,
    failure.address,
    `${failure.folder}:`,
    `the check reads the vendored folder ${failure.folder}, and exclude lists ${failure.exclude}, which no check judges; take ${failure.exclude} out of exclude, and list there anything else under it to leave out; every check that does not read vendored already leaves ${failure.folder} alone`,
  ],
  "landing-revision-required": ({ failure }) => [
    failure.kind,
    `no-new-findings holds debt to its count at the landing commit; give ${TARGET_OPTION.name} the branch this change lands on, such as origin/main, in place of any ${BASE_REVISION_OPTION.name}`,
  ],
};

export const mapSettingsRefusalToFields = (request: {
  readonly failure: SettingsRefusal;
  readonly upgradeCommand: string | undefined;
}): readonly string[] => mapFailureToFields({ table: SETTINGS_REFUSAL_FIELDS, wording: request });
