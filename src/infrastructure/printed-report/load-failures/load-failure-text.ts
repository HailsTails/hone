import type { SymptomUnheld } from "../../../domain/language-layer/rule-content.ts";
import type { LoadFailure } from "../../../domain/report/load-failure.ts";
import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import type { EngineFailure } from "../../../domain/runner/engine-failure.ts";
import type { RunnerFailure } from "../../../domain/runner/runner-failure.ts";
import { mapArgumentProblemToText } from "../argument-problem-text.ts";
import { mapSymptomUnheldToText } from "../symptoms/symptom-lines.ts";
import { mapConfigRootUntrackedToFields } from "./config-root-untracked-fields.ts";
import {
  type EachEngineFailure,
  mapEngineFailureToEachFailure,
  mapEngineFailureToFields,
} from "./engine-failure-fields.ts";
import { mapFailureToFields } from "./failure-fields-table.ts";
import { mapGitFailedDetailToFields } from "./git-failed-fields.ts";
import { mapInstallRootCauseToText } from "./install-root-cause-text.ts";
import { mapMalformedDetailToText } from "./malformed-detail-text.ts";
import { RECORDS_SPLIT_FAULT_FIELDS } from "./records-split-fault-fields.ts";
import { RULE_SET_FAULT_FIELDS } from "./rule-set-fault-fields.ts";
import { mapRunnerFailureToFields } from "./runner-failure-fields.ts";

type RunnerFailedLoad = Extract<LoadFailure, { readonly kind: "runner-failed" }>;

type EachLoadFailure =
  | Exclude<LoadFailure, RunnerFailedLoad | EngineFailure>
  | (Omit<RunnerFailedLoad, "failures"> & { readonly failure: RunnerFailure });

type LoadFailureKind = EachLoadFailure["kind"];

type LoadFailureOfKind<Kind extends LoadFailureKind> = Extract<
  EachLoadFailure,
  { readonly kind: Kind }
>;

type LoadFailureFields = {
  readonly [Kind in LoadFailureKind]: (request: {
    readonly failure: LoadFailureOfKind<Kind>;
  }) => readonly string[];
};

const escapedLineBreaks = (request: { readonly text: string }): string =>
  request.text.replaceAll("\n", "\\n").replaceAll("\r", "\\r");

const JUDGEMENT_CLAUSE_LISTED_REPAIR =
  "a judgement clause is enforced by review and is left out of clauses, adopted or not; remove it";

const SELECTION_ABSENT_REPAIR =
  "holds no disciplines.json; give the folder that holds it, usually the repository root";

const WHY_CHAINS_REQUIRED_REPAIR = `${TOOL_IDENTITY.command} record-debt writes records that give only a reason, and this file requires a whyChain on every record; set "fileExceptionWhyChains": "optional" in it to accept them`;

const BOTH_LAYOUTS_REPAIR = `${TOOL_IDENTITY.name} reads exception records from one layout; keep each record in one of them and remove the other`;

const mapDetailToFields = (request: {
  readonly failure: { readonly detail: string };
}): readonly string[] => [request.failure.detail];

const mapPathAndDetailToFields = (request: {
  readonly failure: { readonly path: string; readonly detail: string };
}): readonly string[] => [request.failure.path, request.failure.detail];

const mapNameToFields = (request: {
  readonly failure: { readonly name: string };
}): readonly string[] => [request.failure.name];

const mapAddressToFields = (request: {
  readonly failure: { readonly address: string };
}): readonly string[] => [request.failure.address];

const mapAddressAndMechanismToFields = (request: {
  readonly failure: { readonly address: string; readonly mechanism: string };
}): readonly string[] => [request.failure.address, request.failure.mechanism];

const LOAD_FAILURE_FIELDS: LoadFailureFields = {
  "arguments-invalid": ({ failure }) => [mapArgumentProblemToText(failure)],
  "git-failed": ({ failure }) => mapGitFailedDetailToFields(failure),
  "unexpected-error": mapDetailToFields,
  "selection-absent": ({ failure }) => [failure.repo, SELECTION_ABSENT_REPAIR],
  "install-root-unresolvable": ({ failure }) => [failure.url, mapInstallRootCauseToText(failure)],
  "file-unreadable": mapPathAndDetailToFields,
  "file-malformed": ({ failure }) => [failure.path, mapMalformedDetailToText(failure)],
  "file-unwritable": mapPathAndDetailToFields,
  "records-unsplittable": ({ failure }) => [
    failure.path,
    ...mapFailureToFields({
      table: RECORDS_SPLIT_FAULT_FIELDS,
      wording: { failure: failure.fault },
    }),
  ],
  "rule-set-invalid": ({ failure }) => [
    failure.path,
    ...mapFailureToFields({ table: RULE_SET_FAULT_FIELDS, wording: { failure: failure.fault } }),
  ],
  "rule-set-not-upgraded": ({ failure }) => [failure.path],
  "item-facts-in-page": ({ failure }) => [failure.path],
  "rule-set-half-upgraded": ({ failure }) => [failure.path, ...failure.files],
  "records-in-both-layouts": ({ failure }) => [
    failure.path,
    `${failure.folder}:`,
    BOTH_LAYOUTS_REPAIR,
  ],
  "why-chains-required": ({ failure }) => [`${failure.path}:`, WHY_CHAINS_REQUIRED_REPAIR],
  "unsupported-version": ({ failure }) => [failure.path, String(JSON.stringify(failure.found))],
  "reserved-rule-set-name": mapNameToFields,
  "unknown-rule-set": mapNameToFields,
  "rule-set-name-collision": ({ failure }) => [failure.name, failure.other],
  "rule-sets-share-a-check": ({ failure }) => [failure.check, ...failure.ruleSets],
  "duplicate-clause": ({ failure }) => [failure.address, failure.prefixedAddress],
  "unknown-discipline": mapAddressToFields,
  "unknown-clause": mapAddressToFields,
  "judgement-clause-selected": mapAddressToFields,
  "judgement-clause-listed": ({ failure }) => [
    `${failure.address}:`,
    JUDGEMENT_CLAUSE_LISTED_REPAIR,
  ],
  "config-root-untracked": ({ failure }) => mapConfigRootUntrackedToFields(failure),
  "mechanism-not-allowed": mapAddressAndMechanismToFields,
  "piece-missing": mapAddressAndMechanismToFields,
  "runner-missing": ({ failure }) => [failure.mechanism],
  "runner-failed": ({ failure }) => [
    failure.mechanism,
    ...mapRunnerFailureToFields({ failure: failure.failure }),
  ],
};

const mapLoadFailureToFields = <Kind extends LoadFailureKind>(request: {
  readonly failure: LoadFailureOfKind<Kind> & { readonly kind: Kind };
}): readonly string[] => {
  const mapFailureToFields: LoadFailureFields[Kind] = LOAD_FAILURE_FIELDS[request.failure.kind];
  return mapFailureToFields(request);
};

type EachLoadFailures = readonly [EachLoadFailure, ...EachLoadFailure[]];

const mapLoadFailureToEachFailure = (
  failure: Exclude<LoadFailure, EngineFailure>,
): EachLoadFailures => {
  if (failure.kind !== "runner-failed") return [failure];
  const { failures, ...runner } = failure;
  const [first, ...rest] = failures;
  return [
    { ...runner, failure: first },
    ...rest.map((each): EachLoadFailure => ({ ...runner, failure: each })),
  ];
};

const mapFieldsToDetail = (fields: readonly string[]): string =>
  fields.map((text) => escapedLineBreaks({ text })).join(" ");

const mapEachFailureToDetail = (failure: EachLoadFailure): string =>
  mapFieldsToDetail([failure.kind, ...mapLoadFailureToFields({ failure })]);

const mapEachEngineFailureToDetail = (failure: EachEngineFailure): string =>
  mapFieldsToDetail(mapEngineFailureToFields({ failure }));

const mapLoadFailureToDetails = (request: {
  readonly failure: LoadFailure | SymptomUnheld;
}): readonly [string, ...string[]] => {
  const { failure } = request;
  if (failure.kind === "symptom-unheld") {
    return [mapFieldsToDetail([failure.kind, mapSymptomUnheldToText({ failure })])];
  }
  if (
    failure.kind === "engine-missing" ||
    failure.kind === "engine-invalid" ||
    failure.kind === "engine-failed"
  ) {
    const [first, ...rest] = mapEngineFailureToEachFailure(failure);
    return [mapEachEngineFailureToDetail(first), ...rest.map(mapEachEngineFailureToDetail)];
  }
  const [first, ...rest] = mapLoadFailureToEachFailure(failure);
  return [mapEachFailureToDetail(first), ...rest.map(mapEachFailureToDetail)];
};

export const mapLoadFailureToDetail = (request: {
  readonly failure: LoadFailure | SymptomUnheld;
}): string => mapLoadFailureToDetails(request).join("\n");

export const mapDetailToLoadFailureLine = (request: { readonly detail: string }): string =>
  `load failure: ${request.detail}`;

export const mapLoadFailureToLines = (request: {
  readonly failure: LoadFailure | SymptomUnheld;
}): readonly [string, ...string[]] => {
  const [first, ...rest] = mapLoadFailureToDetails(request);
  return [
    mapDetailToLoadFailureLine({ detail: first }),
    ...rest.map((detail) => mapDetailToLoadFailureLine({ detail })),
  ];
};

export const mapLoadFailureToText = (request: { readonly failure: LoadFailure }): string =>
  mapLoadFailureToLines(request)
    .map((line) => `${line}\n`)
    .join("");
