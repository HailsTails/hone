import type { Result } from "../../src/domain/result.ts";
import { mapExecutionFailureToText } from "../../src/infrastructure/printed-report/execution-failure-text.ts";
import {
  type FailureFieldsTable,
  mapFailureToFields,
} from "../../src/infrastructure/printed-report/load-failures/failure-fields-table.ts";
import { mapPackageCommandFailureToText } from "../packaging/packaging-failure-text.ts";
import { mapEffectFailureToText } from "./effect-failure-text.ts";
import type { ProofFailure, ProofFault, ProofPass, ProofStep } from "./install-proof-failure.ts";
import {
  type ManifestFault,
  mapExpectedLineToText,
  type NotExitedCause,
  type StepExpectation,
  type StepRun,
} from "./install-proof-plan.ts";

const PASS_LINE = "install proof: pass";

const STEP_FIELDS: FailureFieldsTable<ProofStep, unknown> = {
  "locate-package-root": () => ["locate the package root"],
  "read-arguments": ({ failure }) => ["read the arguments", JSON.stringify(failure.given)],
  "resolve-tarball": ({ failure }) => ["resolve", failure.given],
  "read-file": ({ failure }) => ["read", failure.file],
  "settings-in": ({ failure }) => [failure.file],
  "create-temporary-root": () => ["create the temporary consumer root"],
  "remove-temporary-root": () => ["remove the temporary consumer root"],
  "copy-tarball": ({ failure }) => ["copy", failure.given, "into the temporary consumer root"],
  "locate-tarball": ({ failure }) => ["locate the packed tarball from", failure.consumer],
  "prepare-consumer": ({ failure }) => ["prepare the consumer", failure.repo],
  "install-tarball": ({ failure }) => ["pnpm install the packed tarball into", failure.consumer],
  "ship-no-source": ({ failure }) => [
    failure.consumer,
    "installed package holds no TypeScript source to strip",
  ],
  "run-from-install": ({ failure }) => [
    failure.consumer,
    "runs the package from where pnpm put it",
  ],
  "resolve-dependencies": ({ failure }) => [
    failure.consumer,
    "resolves each dependency beside the package",
  ],
  git: ({ failure }) => ["git", ...failure.arguments, "in", failure.consumer],
  command: ({ failure }) => [failure.consumer, failure.script],
  "read-consumer-file": ({ failure }) => [failure.consumer, failure.path],
  typecheck: ({ failure }) => [failure.consumer, "tsc -p", failure.project],
  lint: ({ failure }) => [failure.consumer, "lint in", failure.directory],
  "run-script": ({ failure }) => [failure.consumer, "node", failure.script],
};

const MANIFEST_FAULT_FIELDS: FailureFieldsTable<ManifestFault, unknown> = {
  "parser-text": ({ failure }) => [failure.text],
  "loader-pin-missing": ({ failure }) => [
    "no development pin for the config loader",
    failure.loader,
  ],
  "peer-pin-missing": ({ failure }) => [
    "no development pin",
    failure.pinName,
    "for the peer",
    failure.peer,
  ],
  "pin-not-an-alias": ({ failure }) => [
    "the development pin",
    failure.pinName,
    "is",
    `${failure.pin},`,
    "not an alias of",
    failure.peer,
  ],
  "peer-undeclared": ({ failure }) => [failure.peer, "is not a declared peer"],
  "pin-sections-unread": ({ failure }) => ["its pins cannot be read at", failure.fields.join(", ")],
  "package-manager-unpinned": ({ failure }) => [
    "the package pins no",
    failure.key,
    "for a consumer to install with",
  ],
  "release-age-unset": ({ failure }) => ["sets no", failure.key, "for a consumer to install under"],
  "version-unnamed": ({ failure }) => ["its package.json names no", failure.key],
};

const NOT_EXITED_FIELDS: FailureFieldsTable<NotExitedCause, unknown> = {
  "directory-not-absolute": ({ failure }) => [failure.directory, "is not an absolute path"],
  "run-failed": ({ failure }) => [mapExecutionFailureToText(failure)],
};

const mapManifestFaultToText = (request: { readonly fault: ManifestFault }): string =>
  mapFailureToFields({ table: MANIFEST_FAULT_FIELDS, wording: { failure: request.fault } }).join(
    " ",
  );

const mapCauseToText = (request: { readonly cause: NotExitedCause }): string =>
  mapFailureToFields({ table: NOT_EXITED_FIELDS, wording: { failure: request.cause } }).join(" ");

const mapExpectationToText = (request: { readonly expectation: StepExpectation }): string =>
  JSON.stringify(
    request.expectation.output.map((line) => `${mapExpectedLineToText({ line })}\n`).join(""),
  );

const mapRunToText = (request: { readonly run: StepRun }): string =>
  request.run.outcome === "exited"
    ? `got exit ${request.run.exitCode} and output ${JSON.stringify(request.run.output)}`
    : `it did not exit: ${mapCauseToText({ cause: request.run.cause })}`;

const FAULT_FIELDS: FailureFieldsTable<ProofFault, unknown> = {
  unconverted: ({ failure }) => [failure.text],
  "parser-text": ({ failure }) => [mapEffectFailureToText({ failure })],
  "path-not-absolute": ({ failure }) => [mapEffectFailureToText({ failure })],
  "not-as-expected": ({ failure }) => [
    `expected exit ${failure.expectation.exitCode} and output`,
    `${mapExpectationToText(failure)},`,
    mapRunToText(failure),
  ],
  "did-not-exit": ({ failure }) => ["did not exit:", mapCauseToText(failure)],
  "exited-nonzero": ({ failure }) => [`exit ${failure.exitCode}\n${failure.output}`],
  "pages-missing": ({ failure }) => [
    "the report names pages the installed package does not hold:",
    failure.pages.join(", "),
  ],
  "reads-otherwise": ({ failure }) => [
    "expected",
    `${JSON.stringify(failure.expected)},`,
    "but it reads",
    JSON.stringify(failure.actual),
  ],
  "shipped-files-unexpected": ({ failure }) => [
    `found ${failure.sources} .ts and ${failure.modules} .js files under`,
    failure.folder,
  ],
  "no-shared-root": ({ failure }) => [failure.path, "shares no root with", failure.root],
  "outside-root": ({ failure }) => [failure.path, "lies outside", failure.root],
  "dependency-not-installed": ({ failure }) => [
    failure.name,
    "is not installed at",
    `${failure.folder}:`,
    failure.cause.text,
  ],
  "dependency-manifest-invalid": ({ failure }) => [
    failure.name,
    "at",
    `${failure.folder}:`,
    mapManifestFaultToText(failure),
  ],
  "range-not-caret": ({ failure }) => [
    failure.name,
    "is published as",
    `${failure.range},`,
    "which is not a caret range of one release",
  ],
  "dependency-outside-range": ({ failure }) => [
    failure.name,
    "is",
    failure.version,
    "at",
    `${failure.folder},`,
    "outside the published",
    failure.range,
  ],
  "arguments-unrecognised": ({ failure }) => [
    "install-proof takes no arguments, to pack the package itself, or",
    failure.option,
    "<path>, to prove a packed tarball",
  ],
  "working-directory-unusable": () => ["the working directory is unusable"],
  "manifest-invalid": ({ failure }) => [mapManifestFaultToText(failure)],
};

const mapStepToText = (request: { readonly step: ProofStep }): string =>
  mapFailureToFields({ table: STEP_FIELDS, wording: { failure: request.step } }).join(" ");

const FAILURE_FIELDS: FailureFieldsTable<ProofFailure, unknown> = {
  "step-failed": ({ failure }) => [
    `FAIL: ${mapStepToText(failure)}:`,
    mapFailureToFields({ table: FAULT_FIELDS, wording: { failure: failure.fault } }).join(" "),
  ],
  "pack-failed": ({ failure }) => [mapPackageCommandFailureToText(failure)],
};

const PASS_FIELDS: FailureFieldsTable<ProofPass, unknown> = {
  "as-expected": ({ failure }) => [
    `ok: ${mapStepToText(failure)}`,
    `-> exit ${failure.exitCode}, output exactly as expected`,
  ],
  "reads-as-expected": ({ failure }) => [
    `ok: ${mapStepToText(failure)}`,
    "reads exactly as expected",
  ],
  "ships-no-source": ({ failure }) => [
    `ok: ${failure.consumer}`,
    "installed package holds no TypeScript source to strip",
  ],
  "runs-from": ({ failure }) => [
    `ok: ${failure.consumer}`,
    "runs the package from",
    failure.location,
  ],
  "resolves-dependencies": ({ failure }) => [
    `ok: ${failure.consumer}`,
    "resolves",
    failure.resolved.map(({ name, version }) => `${name} ${version}`).join(", "),
    "beside the package, within each published range, where pnpm installed it",
  ],
};

export const mapProofPassToText = (request: { readonly pass: ProofPass }): string =>
  mapFailureToFields({ table: PASS_FIELDS, wording: { failure: request.pass } }).join(" ");

export const mapProofFailureToText = (request: {
  readonly outcome: Result<null, ProofFailure>;
}): string =>
  request.outcome.outcome === "ok"
    ? PASS_LINE
    : mapFailureToFields({
        table: FAILURE_FIELDS,
        wording: { failure: request.outcome.error },
      }).join(" ");
