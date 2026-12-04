import type {
  RecordIssue,
  RecordsDocumentRefusal,
} from "../../../domain/records/hone-records/hone-record.ts";
import {
  NAMED_FOLDER_KINDS,
  RECORDS_FILE_EXTENSION,
  RECORDS_FOLDER,
  SINGLE_FILE_KINDS,
} from "../../../domain/records/hone-records/records-layout.ts";
import type {
  AllowedEngines,
  CatalogueNotRead,
  EngineNaming,
  RunLoadFailure,
} from "../../../domain/report/run-load-failure.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import type { CheckSettingsListing } from "../../../domain/settings/check-choices.ts";
import {
  SETTINGS_FILE_NAME,
  VERSION_ONE_SETTINGS_FILE_NAME,
} from "../../../domain/settings/settings-file.ts";
import { onOneLine, quoted } from "../printed-text.ts";
import { recordsFileText } from "../records/record-lines.ts";
import { projectionMissingLine, projectionProblemLine } from "../run-state-lines.ts";
import { symptomUnheldText } from "../symptoms/symptom-lines.ts";
import { mapConfigRootUntrackedToFields } from "./config-root-untracked-fields.ts";
import { mapRunnerFailureToFields } from "./runner-failure-fields.ts";

type RunLoadFailureKind = RunLoadFailure["kind"];

type RunLoadFailureOfKind<Kind extends RunLoadFailureKind> = Extract<
  RunLoadFailure,
  { readonly kind: Kind }
>;

type RunLoadFailureFields = {
  readonly [Kind in RunLoadFailureKind]: (request: {
    readonly failure: RunLoadFailureOfKind<Kind>;
    readonly upgradeCommand: string | undefined;
  }) => readonly string[];
};

const LOAD_FAILURE_LEAD = "load failure:";

const WHOLE_DOCUMENT = "document";

const ONE_RULE_TODAY = "these checks are one rule today, so they";

const LISTED_TO_RUN = "checkSettings gives settings only to a check listed to run";

const RECORDS_FILES = `a records file is ${SINGLE_FILE_KINDS.map((kind) => `${kind}${RECORDS_FILE_EXTENSION}`).join(" or ")}, or a ${RECORDS_FILE_EXTENSION} file named for its symptom, or for its recipe in ${NAMED_FOLDER_KINDS.at(-1)}, inside the folder ${NAMED_FOLDER_KINDS.slice(0, -1).join(", ")} or ${NAMED_FOLDER_KINDS.at(-1)} of ${RECORDS_FOLDER}`;

const engineText = (request: { readonly engine: EngineNaming }): string =>
  request.engine.named === "engine" ? request.engine.engine.name : request.engine.mechanism;

const allowedText = (request: { readonly allowed: AllowedEngines }): string =>
  request.allowed.stated === "by-catalogue"
    ? `it runs on ${request.allowed.engines.join(" or ")}; list it with one of those`
    : "the rule set does not run that check on that engine, though its catalogue says it does; list the check with an engine its rule set runs it on, or correct the rule set";

const settingsListingRepair = (request: { readonly listing: CheckSettingsListing }): string =>
  request.listing === "unlisted"
    ? "list it under checks or remove its settings"
    : "run it or remove its settings";

const issueText = (request: { readonly issue: RecordIssue }): string => {
  const path = request.issue.path.length === 0 ? WHOLE_DOCUMENT : request.issue.path.join(".");
  return `${path}: ${onOneLine({ text: request.issue.message })}`;
};

const documentRefusalText = (request: { readonly refusal: RecordsDocumentRefusal }): string => {
  const { refusal } = request;
  const lead = `${recordsFileText(refusal)} ${refusal.kind}`;
  switch (refusal.kind) {
    case "not-a-records-file":
      return lead;
    case "unknown-rule-set":
      return `${lead} ${refusal.ruleSet}: no check this run reads comes from that rule set; declare it in ${SETTINGS_FILE_NAME} and list its checks, or remove its records`;
    case "document-refused":
      return `${lead} ${refusal.issues.map((issue) => issueText({ issue })).join(", ")}`;
  }
};

const mapCatalogueNotReadToFields = (request: {
  readonly failure: CatalogueNotRead;
}): readonly string[] => {
  const { failure } = request;
  switch (failure.reason.reason) {
    case "absent":
      return [
        `${failure.path}:`,
        `the symptom catalogue is missing from this install; reinstall ${TOOL_IDENTITY.packageName}`,
      ];
    case "unreadable":
      return [failure.path, failure.reason.detail];
  }
};

const upgradeCommandText = (request: { readonly upgradeCommand: string | undefined }): string =>
  request.upgradeCommand ?? "hone upgrade";

const mapDetailToFields = (request: {
  readonly failure: { readonly detail: string };
}): readonly string[] => [request.failure.detail];

const mapPathAndDetailToFields = (request: {
  readonly failure: { readonly path: string; readonly detail: string };
}): readonly string[] => [request.failure.path, request.failure.detail];

const mapNameToFields = (request: {
  readonly failure: { readonly name: string };
}): readonly string[] => [request.failure.name];

const mapRecordsFileAndDetailToFields = (request: {
  readonly failure: { readonly file: RepoPath; readonly detail: string };
}): readonly string[] => [recordsFileText(request.failure), request.failure.detail];

const RUN_LOAD_FAILURE_FIELDS: RunLoadFailureFields = {
  "arguments-invalid": mapDetailToFields,
  "git-failed": mapDetailToFields,
  "unexpected-error": mapDetailToFields,
  "install-root-unresolvable": ({ failure }) => [failure.url, failure.detail],
  "file-unreadable": mapPathAndDetailToFields,
  "file-malformed": mapPathAndDetailToFields,
  "file-unwritable": mapPathAndDetailToFields,
  "rule-set-invalid": mapPathAndDetailToFields,
  "file-unremovable": ({ failure }) => [
    failure.file,
    "could not remove the projection file:",
    failure.detail,
  ],
  "unsupported-version": ({ failure }) => [failure.path, String(JSON.stringify(failure.found))],
  "reserved-rule-set-name": mapNameToFields,
  "unknown-rule-set": mapNameToFields,
  "rule-set-name-collision": ({ failure }) => [failure.name, failure.other],
  "rule-sets-share-a-check": ({ failure }) => [
    `${failure.check}:`,
    `rule sets ${failure.ruleSets.join(" and ")} both hold this check, so its findings and records would be credited to the wrong one; rename the check in one of them`,
  ],
  "config-root-untracked": ({ failure }) => mapConfigRootUntrackedToFields(failure),
  "config-absent": ({ failure }) => [
    failure.repo,
    `holds no ${SETTINGS_FILE_NAME}; give the folder that holds it, usually the repository root`,
  ],
  "settings-in-both-versions": ({ failure }) => [
    `${failure.repo}:`,
    `it holds both ${VERSION_ONE_SETTINGS_FILE_NAME} and ${SETTINGS_FILE_NAME}; keep the one this repository runs on and remove the other`,
  ],
  "not-ready-yet": ({ failure }) => [
    `${failure.what.command}:`,
    `this release runs ${failure.what.command} on version 1 files only, and this repository holds ${SETTINGS_FILE_NAME}`,
  ],
  "landing-revision-required": () => [
    "no-new-findings holds debt to its count at the landing commit; give --base-revision the full SHA of the commit this change lands on, such as git merge-base HEAD origin/main",
  ],
  "projection-stale": ({ failure }) => [
    "scope" in failure.problem
      ? projectionProblemLine({ ...failure, problem: failure.problem })
      : projectionMissingLine({ ...failure, unmeasured: failure.problem }),
  ],
  "unknown-check": ({ failure }) => [failure.check],
  "review-only-listed": ({ failure }) => [
    `${failure.check}:`,
    "a check enforced by review has no engine and is left out of checks; remove it",
  ],
  "duplicate-check": ({ failure }) => [failure.key, failure.check, failure.prefixedCheck],
  "engine-not-allowed": ({ failure }) => [
    failure.check,
    `${failure.engine}:`,
    allowedText(failure),
  ],
  "engine-missing": ({ failure }) => [engineText(failure)],
  "engine-invalid": ({ failure }) => [engineText(failure), failure.detail],
  "engine-failed": ({ failure }) => [
    engineText(failure),
    ...mapRunnerFailureToFields({ failure: failure.failure }),
  ],
  "check-missing": ({ failure }) => [failure.check, engineText(failure)],
  "checks-run-together": ({ failure }) => [
    failure.check,
    `${failure.others.join(" ")}:`,
    `${ONE_RULE_TODAY} run together; list each of them as ${failure.check} is listed`,
  ],
  "check-settings-refused": ({ failure }) => [
    failure.check,
    `${failure.listing}:`,
    `${LISTED_TO_RUN}; ${settingsListingRepair(failure)}`,
  ],
  "check-settings-differ": ({ failure }) => [
    failure.check,
    `${failure.other}:`,
    `${ONE_RULE_TODAY} take one set of settings; give them the same settings`,
  ],
  "records-folder-unreadable": ({ failure }) => [
    recordsFileText({ file: failure.folder }),
    failure.detail,
  ],
  "records-file-unreadable": mapRecordsFileAndDetailToFields,
  "records-file-not-json": mapRecordsFileAndDetailToFields,
  "not-a-records-file": ({ failure }) => [
    `${recordsFileText(failure)}:`,
    `${RECORDS_FILES}; move this file to where its kind belongs, or out of ${RECORDS_FOLDER} if it holds no records`,
  ],
  "not-a-records-name": ({ failure }) => [
    recordsFileText({ file: failure.folder }),
    `${quoted({ text: failure.name })}:`,
    "no repository path can hold that name; rename it",
  ],
  "records-refused": ({ failure }) => [
    failure.refusals.map((refusal) => documentRefusalText({ refusal })).join("; "),
  ],
  "catalogue-not-read": mapCatalogueNotReadToFields,
  "upgrade-needed": (request) => [
    `${request.failure.path}:`,
    `this is a version 1 file; run ${upgradeCommandText(request)}, which rewrites every version 1 file as version 2, and commit what it writes`,
  ],
  "rule-set-not-upgraded": (request) => [
    `${request.failure.path}:`,
    `this rule set is in the version 1 layout; run ${upgradeCommandText(request)}, which rewrites it as version 2, and commit what it writes`,
  ],
  "rule-set-half-upgraded": ({ failure }) => [
    `${failure.path}:`,
    "this rule set holds both version 1 discipline files and version 2 items, so an upgrade stopped part way; remove these version 1 files, or restore the rule set from version control and run the upgrade again:",
    ...failure.files,
  ],
  "symptom-unheld": ({ failure }) => [symptomUnheldText({ failure })],
};

const mapRunLoadFailureToFields = <Kind extends RunLoadFailureKind>(request: {
  readonly failure: RunLoadFailureOfKind<Kind> & { readonly kind: Kind };
  readonly upgradeCommand: string | undefined;
}): readonly string[] => {
  const mapFailureToFields: RunLoadFailureFields[Kind] =
    RUN_LOAD_FAILURE_FIELDS[request.failure.kind];
  return mapFailureToFields(request);
};

export const runLoadFailureLine = (request: {
  readonly failure: RunLoadFailure;
  readonly upgradeCommand: string | undefined;
}): string =>
  [
    LOAD_FAILURE_LEAD,
    request.failure.kind,
    ...mapRunLoadFailureToFields(request).map((text) => onOneLine({ text })),
  ].join(" ");
