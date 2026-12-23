import type { ParserText } from "../../../domain/report/parser-text.ts";
import type {
  CatalogueNotRead,
  OutdatedForm,
  SharedLoadFailure,
} from "../../../domain/report/run-load-failure.ts";
import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import {
  SETTINGS_FILE_NAME,
  VERSION_ONE_SETTINGS_FILE_NAME,
} from "../../../domain/settings/settings-file.ts";
import { mapArgumentProblemToText } from "../argument-problem-text.ts";
import { projectionMissingLine, projectionProblemLine } from "../run-state-lines.ts";
import { mapSymptomUnheldToText } from "../symptoms/symptom-lines.ts";
import { mapConfigRootUntrackedToFields } from "./config-root-untracked-fields.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";
import { mapGitFailedDetailToFields } from "./git-failed-fields.ts";
import { mapInstallRootCauseToText } from "./install-root-cause-text.ts";
import { mapMalformedDetailToText } from "./malformed-detail-text.ts";
import { MEASUREMENT_FAULT_FIELDS } from "./measurement-fault-fields.ts";
import { RULE_SET_FAULT_FIELDS } from "./rule-set-fault-fields.ts";
import { mapUnreadableDetailToText } from "./unreadable-detail-text.ts";

type UpgradeWording = { readonly upgradeCommand: string | undefined };

const ENGINE_NOT_ALLOWED = "engine-not-allowed";

const CHECK_MISSING = "check-missing";

const mapCatalogueNotReadToFields = (
  request: UpgradeWording & { readonly failure: CatalogueNotRead },
): readonly string[] => {
  const { failure } = request;
  switch (failure.reason.reason) {
    case "absent":
      return [
        failure.kind,
        `${failure.path}:`,
        `the symptom catalogue is missing from this install; reinstall ${TOOL_IDENTITY.packageName}`,
      ];
    case "unreadable":
      return [
        failure.kind,
        failure.path,
        ...mapSharedLoadFailureToFields({ ...request, failure: failure.reason.failure }),
      ];
  }
};

const upgradeCommandText = (request: UpgradeWording): string =>
  request.upgradeCommand ?? "hone upgrade";

const mapOutdatedFormToText = (
  request: UpgradeWording & { readonly outdated: OutdatedForm },
): string => {
  switch (request.outdated) {
    case "version-one-file":
      return `this is a version 1 file; run ${upgradeCommandText(request)}, which rewrites every version 1 file for this version, and commit what it writes`;
    case "layers-object-form":
      return `layers is in its earlier form, an object of three folder lists; run ${upgradeCommandText(request)}, which rewrites it as an ordered list of named layers, and commit what it writes`;
  }
};

const mapDetailToFields = (request: {
  readonly failure: { readonly kind: string; readonly detail: string };
}): readonly string[] => [request.failure.kind, request.failure.detail];

const mapPathAndDetailToFields = (request: {
  readonly failure: {
    readonly kind: string;
    readonly path: string;
    readonly detail: ParserText<"node">;
  };
}): readonly string[] => [request.failure.kind, request.failure.path, request.failure.detail.text];

const mapNameToFields = (request: {
  readonly failure: { readonly kind: string; readonly name: string };
}): readonly string[] => [request.failure.kind, request.failure.name];

const SHARED_LOAD_FAILURE_FIELDS: FailureFieldsTable<SharedLoadFailure, UpgradeWording> = {
  ...MEASUREMENT_FAULT_FIELDS,
  "arguments-invalid": ({ failure }) => [failure.kind, mapArgumentProblemToText(failure)],
  "git-failed": ({ failure }) => [failure.kind, ...mapGitFailedDetailToFields(failure)],
  "unexpected-error": mapDetailToFields,
  "install-root-unresolvable": ({ failure }) => [
    failure.kind,
    failure.url,
    mapInstallRootCauseToText(failure),
  ],
  "file-unreadable": ({ failure }) => [
    failure.kind,
    failure.path,
    mapUnreadableDetailToText(failure),
  ],
  "file-malformed": ({ failure }) => [
    failure.kind,
    failure.path,
    mapMalformedDetailToText(failure),
  ],
  "file-unwritable": mapPathAndDetailToFields,
  "rule-set-invalid": ({ failure }) => [
    failure.kind,
    failure.path,
    ...mapFailureToFields({ table: RULE_SET_FAULT_FIELDS, wording: { failure: failure.fault } }),
  ],
  "file-unremovable": ({ failure }) => [
    failure.kind,
    failure.file,
    "could not remove the projection file:",
    failure.detail.text,
  ],
  "unsupported-version": ({ failure }) => [
    failure.kind,
    failure.path,
    String(JSON.stringify(failure.found)),
  ],
  "reserved-rule-set-name": mapNameToFields,
  "unknown-rule-set": mapNameToFields,
  "rule-set-name-collision": ({ failure }) => [failure.kind, failure.name, failure.other],
  "rule-sets-share-a-check": ({ failure }) => [
    failure.kind,
    `${failure.check}:`,
    `rule sets ${failure.ruleSets.join(" and ")} both hold this check, so its findings and records would be credited to the wrong one; rename the check in one of them`,
  ],
  "mechanism-not-allowed": ({ failure }) => [
    ENGINE_NOT_ALLOWED,
    failure.address,
    `${failure.mechanism}:`,
    "the rule set does not run that check on that engine, though its catalogue says it does; list the check with an engine its rule set runs it on, or correct the rule set",
  ],
  "piece-missing": ({ failure }) => [CHECK_MISSING, failure.address, failure.mechanism],
  "config-root-untracked": ({ failure }) => [
    failure.kind,
    ...mapConfigRootUntrackedToFields(failure),
  ],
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
  "not-ready-yet": ({ failure }) => [
    failure.kind,
    `${failure.what.command}:`,
    `this release runs ${failure.what.command} on version 1 files only, and this repository holds ${SETTINGS_FILE_NAME}`,
  ],
  "projection-stale": ({ failure }) => [
    failure.kind,
    "scope" in failure.problem
      ? projectionProblemLine({ ...failure, problem: failure.problem })
      : projectionMissingLine({ ...failure, unmeasured: failure.problem }),
  ],
  "catalogue-not-read": mapCatalogueNotReadToFields,
  "upgrade-needed": (request) => [
    request.failure.kind,
    `${request.failure.path}:`,
    mapOutdatedFormToText({ ...request, outdated: request.failure.outdated }),
  ],
  "rule-set-not-upgraded": (request) => [
    request.failure.kind,
    `${request.failure.path}:`,
    `this rule set is in the version 1 layout; run ${upgradeCommandText(request)}, which rewrites it for this version, and commit what it writes`,
  ],
  "item-facts-in-page": (request) => [
    request.failure.kind,
    `${request.failure.path}:`,
    `this item holds its facts in a fenced json block, the layout before 3.0; run ${upgradeCommandText(request)}, which moves them into a .json file beside the page, and commit what it writes`,
  ],
  "rule-set-half-upgraded": ({ failure }) => [
    failure.kind,
    `${failure.path}:`,
    "this rule set holds both version 1 discipline files and items of this version, so an upgrade stopped part way; remove these version 1 files, or restore the rule set from version control and run the upgrade again:",
    ...failure.files,
  ],
  "symptom-unheld": ({ failure }) => [failure.kind, mapSymptomUnheldToText({ failure })],
};

export const mapSharedLoadFailureToFields = (request: {
  readonly failure: SharedLoadFailure;
  readonly upgradeCommand: string | undefined;
}): readonly string[] =>
  mapFailureToFields({ table: SHARED_LOAD_FAILURE_FIELDS, wording: request });
