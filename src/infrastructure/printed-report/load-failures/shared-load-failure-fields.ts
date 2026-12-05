import type {
  CatalogueNotRead,
  OutdatedForm,
  SharedLoadFailure,
} from "../../../domain/report/run-load-failure.ts";
import type { TargetRefusal } from "../../../domain/repository/target-refusal.ts";
import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import {
  SETTINGS_FILE_NAME,
  VERSION_ONE_SETTINGS_FILE_NAME,
} from "../../../domain/settings/settings-file.ts";
import { BASE_REVISION_OPTION, TARGET_OPTION } from "../../command-line/arguments/command-line.ts";
import { projectionMissingLine, projectionProblemLine } from "../run-state-lines.ts";
import { symptomUnheldText } from "../symptoms/symptom-lines.ts";
import { mapConfigRootUntrackedToFields } from "./config-root-untracked-fields.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";

type UpgradeWording = { readonly upgradeCommand: string | undefined };

const ENGINE_NOT_ALLOWED = "engine-not-allowed";

const CHECK_MISSING = "check-missing";

const mapCatalogueNotReadToFields = (request: {
  readonly failure: CatalogueNotRead;
}): readonly string[] => {
  const { failure } = request;
  switch (failure.reason.reason) {
    case "absent":
      return [
        failure.kind,
        `${failure.path}:`,
        `the symptom catalogue is missing from this install; reinstall ${TOOL_IDENTITY.packageName}`,
      ];
    case "unreadable":
      return [failure.kind, failure.path, failure.reason.detail];
  }
};

const upgradeCommandText = (request: UpgradeWording): string =>
  request.upgradeCommand ?? "hone upgrade";

const mapOutdatedFormToText = (
  request: UpgradeWording & { readonly outdated: OutdatedForm },
): string => {
  switch (request.outdated) {
    case "version-one-file":
      return `this is a version 1 file; run ${upgradeCommandText(request)}, which rewrites every version 1 file as version 2, and commit what it writes`;
    case "layers-object-form":
      return `layers is in its earlier form, an object of three folder lists; run ${upgradeCommandText(request)}, which rewrites it as an ordered list of named layers, and commit what it writes`;
  }
};

const mapDetailToFields = (request: {
  readonly failure: { readonly kind: string; readonly detail: string };
}): readonly string[] => [request.failure.kind, request.failure.detail];

const mapPathAndDetailToFields = (request: {
  readonly failure: { readonly kind: string; readonly path: string; readonly detail: string };
}): readonly string[] => [request.failure.kind, request.failure.path, request.failure.detail];

const mapTargetRefusalToRemedy = (refusal: TargetRefusal): string => {
  switch (refusal.kind) {
    case "target-unreadable":
      return "is not a commit in this clone; fetch it, and for a remote's default branch run git remote set-head <remote> --auto";
    case "target-without-merge-base":
      return "shares no history with HEAD in this clone; in a shallow clone, run git fetch --unshallow <remote>";
  }
};

const mapTargetRefusalToFields = (request: {
  readonly failure: TargetRefusal;
}): readonly string[] => [
  request.failure.kind,
  request.failure.target,
  mapTargetRefusalToRemedy(request.failure),
];

const mapNameToFields = (request: {
  readonly failure: { readonly kind: string; readonly name: string };
}): readonly string[] => [request.failure.kind, request.failure.name];

const SHARED_LOAD_FAILURE_FIELDS: FailureFieldsTable<SharedLoadFailure, UpgradeWording> = {
  "arguments-invalid": mapDetailToFields,
  "git-failed": mapDetailToFields,
  "unexpected-error": mapDetailToFields,
  "install-root-unresolvable": ({ failure }) => [failure.kind, failure.url, failure.detail],
  "file-unreadable": mapPathAndDetailToFields,
  "file-malformed": mapPathAndDetailToFields,
  "file-unwritable": mapPathAndDetailToFields,
  "rule-set-invalid": mapPathAndDetailToFields,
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
  "landing-revision-required": ({ failure }) => [
    failure.kind,
    "no-new-findings holds debt to its count at the landing commit; give --base-revision the full SHA of the commit this change lands on, such as git merge-base HEAD origin/main",
  ],
  "base-required": ({ failure }) => [
    failure.kind,
    `give ${BASE_REVISION_OPTION.name} or ${TARGET_OPTION.name}, or set target in ${SETTINGS_FILE_NAME}`,
  ],
  "target-unreadable": mapTargetRefusalToFields,
  "target-without-merge-base": mapTargetRefusalToFields,
  "base-revision-outside-history": ({ failure }) => [
    failure.kind,
    failure.revision,
    `is not in this branch's history; give ${TARGET_OPTION.name} ${failure.revision} to measure from where this branch leaves it`,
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
    `this rule set is in the version 1 layout; run ${upgradeCommandText(request)}, which rewrites it as version 2, and commit what it writes`,
  ],
  "rule-set-half-upgraded": ({ failure }) => [
    failure.kind,
    `${failure.path}:`,
    "this rule set holds both version 1 discipline files and version 2 items, so an upgrade stopped part way; remove these version 1 files, or restore the rule set from version control and run the upgrade again:",
    ...failure.files,
  ],
  "symptom-unheld": ({ failure }) => [failure.kind, symptomUnheldText({ failure })],
};

export const mapSharedLoadFailureToFields = (request: {
  readonly failure: SharedLoadFailure;
  readonly upgradeCommand: string | undefined;
}): readonly string[] =>
  mapFailureToFields({ table: SHARED_LOAD_FAILURE_FIELDS, wording: request });
