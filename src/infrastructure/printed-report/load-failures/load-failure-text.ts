import type { LoadFailure } from "../../../domain/command-line/load-failure.ts";
import type { SymptomUnheld } from "../../../domain/language-layer/rule-content.ts";
import { createRunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import type { VersionOneLoadFailure } from "../../../domain/report/upgrade/version-one-load-failure.ts";
import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import type { EngineFailure } from "../../../domain/runner/engine-failure.ts";
import type { RunnerFailure } from "../../../domain/runner/runner-failure.ts";
import { onOneLine } from "../printed-text.ts";
import { RECORDS_SPLIT_FAULT_FIELDS } from "../upgrade/records-split-fault-fields.ts";
import {
  type EachEngineFailure,
  mapEngineFailureToEachFailure,
  mapEngineFailureToFields,
} from "./engine-failure-fields.ts";
import { mapFailureToFields } from "./failure-fields-table.ts";
import { mapDetailToLoadFailureLine, mapRunLoadFailureToDetails } from "./load-failure-lines.ts";
import { mapRunnerFailureToFields } from "./runner-failure-fields.ts";

type RunnerFailedLoad = Extract<VersionOneLoadFailure, { readonly kind: "runner-failed" }>;

type EachVersionOneFailure =
  | Exclude<VersionOneLoadFailure, RunnerFailedLoad>
  | (Omit<RunnerFailedLoad, "failures"> & { readonly failure: RunnerFailure });

type VersionOneKind = EachVersionOneFailure["kind"];

type VersionOneFailureOfKind<Kind extends VersionOneKind> = Extract<
  EachVersionOneFailure,
  { readonly kind: Kind }
>;

type VersionOneFailureFields = {
  readonly [Kind in VersionOneKind]: (request: {
    readonly failure: VersionOneFailureOfKind<Kind>;
  }) => readonly string[];
};

type FrontDoorFailure = LoadFailure | SymptomUnheld;

type FrontDoorKind = FrontDoorFailure["kind"];

type FrontDoorFailureOfKind<Kind extends FrontDoorKind> = Extract<
  FrontDoorFailure,
  { readonly kind: Kind }
>;

type Details = readonly [string, ...string[]];

type FrontDoorDetails = {
  readonly [Kind in FrontDoorKind]: (request: {
    readonly failure: FrontDoorFailureOfKind<Kind>;
  }) => Details;
};

const JUDGEMENT_CLAUSE_LISTED_REPAIR =
  "a judgement clause is enforced by review and is left out of clauses, adopted or not; remove it";

const SELECTION_ABSENT_REPAIR =
  "holds no disciplines.json; give the folder that holds it, usually the repository root";

const BOTH_LAYOUTS_REPAIR = `${TOOL_IDENTITY.name} reads exception records from one layout; keep each record in one of them and remove the other`;

const mapAddressToFields = (request: {
  readonly failure: { readonly address: string };
}): readonly string[] => [request.failure.address];

const mapAddressAndMechanismToFields = (request: {
  readonly failure: { readonly address: string; readonly mechanism: string };
}): readonly string[] => [request.failure.address, request.failure.mechanism];

const VERSION_ONE_FAILURE_FIELDS: VersionOneFailureFields = {
  "selection-absent": ({ failure }) => [failure.repo, SELECTION_ABSENT_REPAIR],
  "records-unsplittable": ({ failure }) => [
    failure.path,
    ...mapFailureToFields({
      table: RECORDS_SPLIT_FAULT_FIELDS,
      wording: { failure: failure.fault },
    }),
  ],
  "records-in-both-layouts": ({ failure }) => [
    failure.path,
    `${failure.folder}:`,
    BOTH_LAYOUTS_REPAIR,
  ],
  "duplicate-clause": ({ failure }) => [failure.address, failure.prefixedAddress],
  "unknown-discipline": mapAddressToFields,
  "unknown-clause": mapAddressToFields,
  "judgement-clause-selected": mapAddressToFields,
  "judgement-clause-listed": ({ failure }) => [
    `${failure.address}:`,
    JUDGEMENT_CLAUSE_LISTED_REPAIR,
  ],
  "mechanism-not-allowed": mapAddressAndMechanismToFields,
  "piece-missing": mapAddressAndMechanismToFields,
  "runner-missing": ({ failure }) => [failure.mechanism],
  "runner-failed": ({ failure }) => [
    failure.mechanism,
    ...mapRunnerFailureToFields({ failure: failure.failure }),
  ],
};

const mapVersionOneFailureToFields = <Kind extends VersionOneKind>(request: {
  readonly failure: VersionOneFailureOfKind<Kind> & { readonly kind: Kind };
}): readonly string[] => {
  const mapFailureToFields: VersionOneFailureFields[Kind] =
    VERSION_ONE_FAILURE_FIELDS[request.failure.kind];
  return mapFailureToFields(request);
};

const mapEachVersionOneFailureToDetail = (failure: EachVersionOneFailure): string =>
  mapFieldsToDetail([failure.kind, ...mapVersionOneFailureToFields({ failure })]);

const mapVersionOneFailureToDetails = (request: {
  readonly failure: VersionOneLoadFailure;
}): Details => {
  const { failure } = request;
  if (failure.kind !== "runner-failed") return [mapEachVersionOneFailureToDetail(failure)];
  const { failures, ...runner } = failure;
  const [first, ...rest] = failures;
  return [
    mapEachVersionOneFailureToDetail({ ...runner, failure: first }),
    ...rest.map((each) => mapEachVersionOneFailureToDetail({ ...runner, failure: each })),
  ];
};

const PRINTED_ENGINE_KINDS: { readonly [Kind in EngineFailure["kind"]]: string } = {
  "engine-missing": "runner-missing",
  "check-missing": "piece-missing",
  "engine-invalid": "runner-invalid",
  "engine-failed": "runner-failed",
};

const mapFieldsToDetail = (fields: readonly string[]): string =>
  fields.map((text) => onOneLine({ text })).join(" ");

const mapEachEngineFailureToDetail = (failure: EachEngineFailure): string => {
  const [, ...fields] = mapEngineFailureToFields({ failure });
  return mapFieldsToDetail([PRINTED_ENGINE_KINDS[failure.kind], ...fields]);
};

const mapEngineFailureToDetails = (request: { readonly failure: EngineFailure }): Details => {
  const [first, ...rest] = mapEngineFailureToEachFailure(request.failure);
  return [mapEachEngineFailureToDetail(first), ...rest.map(mapEachEngineFailureToDetail)];
};

const mapContextFailureToDetails = (request: {
  readonly failure: Exclude<FrontDoorFailure, VersionOneLoadFailure>;
}): Details =>
  mapRunLoadFailureToDetails({
    failure: createRunLoadFailure({ source: request.failure }),
    upgradeCommand: undefined,
  });

const FRONT_DOOR_DETAILS: FrontDoorDetails = {
  "selection-absent": mapVersionOneFailureToDetails,
  "records-unsplittable": mapVersionOneFailureToDetails,
  "records-in-both-layouts": mapVersionOneFailureToDetails,
  "duplicate-clause": mapVersionOneFailureToDetails,
  "unknown-discipline": mapVersionOneFailureToDetails,
  "unknown-clause": mapVersionOneFailureToDetails,
  "judgement-clause-selected": mapVersionOneFailureToDetails,
  "judgement-clause-listed": mapVersionOneFailureToDetails,
  "mechanism-not-allowed": mapVersionOneFailureToDetails,
  "piece-missing": mapVersionOneFailureToDetails,
  "runner-missing": mapVersionOneFailureToDetails,
  "runner-failed": mapVersionOneFailureToDetails,
  "arguments-invalid": mapContextFailureToDetails,
  "install-root-unresolvable": mapContextFailureToDetails,
  "unexpected-error": mapContextFailureToDetails,
  "not-ready-yet": mapContextFailureToDetails,
  "git-failed": mapContextFailureToDetails,
  "config-root-untracked": mapContextFailureToDetails,
  "file-unreadable": mapContextFailureToDetails,
  "file-malformed": mapContextFailureToDetails,
  "file-unwritable": mapContextFailureToDetails,
  "symptom-catalogue-absent": mapContextFailureToDetails,
  "unsupported-version": mapContextFailureToDetails,
  "item-facts-in-page": ({ failure }) => [mapFieldsToDetail([failure.kind, failure.path])],
  "rule-sets-share-a-check": ({ failure }) => [
    mapFieldsToDetail([failure.kind, failure.check, ...failure.ruleSets]),
  ],
  "unknown-rule-set": mapContextFailureToDetails,
  "rule-set-invalid": mapContextFailureToDetails,
  "rule-set-not-upgraded": ({ failure }) => [mapFieldsToDetail([failure.kind, failure.path])],
  "rule-set-half-upgraded": ({ failure }) => [
    mapFieldsToDetail([failure.kind, failure.path, ...failure.files]),
  ],
  "reserved-rule-set-name": mapContextFailureToDetails,
  "rule-set-name-collision": mapContextFailureToDetails,
  "upgrade-needed": mapContextFailureToDetails,
  "config-absent": mapContextFailureToDetails,
  "settings-in-both-versions": mapContextFailureToDetails,
  "engine-missing": mapEngineFailureToDetails,
  "check-missing": mapEngineFailureToDetails,
  "engine-invalid": mapEngineFailureToDetails,
  "engine-failed": mapEngineFailureToDetails,
  "symptom-unheld": mapContextFailureToDetails,
};

const mapFrontDoorFailureToDetails = <Kind extends FrontDoorKind>(request: {
  readonly failure: FrontDoorFailureOfKind<Kind> & { readonly kind: Kind };
}): Details => {
  const mapFailureToDetails: FrontDoorDetails[Kind] = FRONT_DOOR_DETAILS[request.failure.kind];
  return mapFailureToDetails(request);
};

export const mapLoadFailureToDetail = (request: { readonly failure: FrontDoorFailure }): string =>
  mapFrontDoorFailureToDetails(request).join("\n");

export const mapLoadFailureToLines = (request: { readonly failure: FrontDoorFailure }): Details => {
  const [first, ...rest] = mapFrontDoorFailureToDetails(request);
  return [
    mapDetailToLoadFailureLine({ detail: first }),
    ...rest.map((detail) => mapDetailToLoadFailureLine({ detail })),
  ];
};

export const mapLoadFailureToText = (request: { readonly failure: LoadFailure }): string =>
  mapLoadFailureToLines(request)
    .map((line) => `${line}\n`)
    .join("");
