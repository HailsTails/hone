import type { SymptomUnheld } from "../../../domain/language-layer/rule-content.ts";
import {
  isVersionOneLoadFailure,
  type UpgradeLoadFailure,
  type VersionOneLoadFailure,
} from "../../../domain/report/upgrade/version-one-load-failure.ts";
import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import type { RunnerFailure } from "../../../domain/runner/runner-failure.ts";
import { mapFailureToFields, mapFailureToText } from "../load-failures/failure-fields-table.ts";
import {
  type LoadFailureDetails,
  mapDetailsToLoadFailureLines,
  mapDetailsToLoadFailureText,
  mapFieldsToDetail,
} from "../load-failures/load-failure-details.ts";
import { mapLoadFailureToDetails } from "../load-failures/load-failure-text.ts";
import { mapRunnerFailureToFields } from "../load-failures/runner-failure-fields.ts";
import { RECORDS_SPLIT_FAULT_FIELDS } from "./records-split-fault-fields.ts";
import { VERSION_ONE_MALFORMED_DETAIL_FIELDS } from "./version-one-malformed-detail-fields.ts";
import { VERSION_ONE_RULE_SET_FAULT_FIELDS } from "./version-one-rule-set-fault-fields.ts";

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
  "file-malformed": ({ failure }) => [
    failure.path,
    mapFailureToText({
      table: VERSION_ONE_MALFORMED_DETAIL_FIELDS,
      wording: { failure: failure.detail },
    }),
  ],
  "rule-set-invalid": ({ failure }) => [
    failure.path,
    ...mapFailureToFields({
      table: VERSION_ONE_RULE_SET_FAULT_FIELDS,
      wording: { failure: failure.fault },
    }),
  ],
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
  mapFieldsToDetail({ fields: [failure.kind, ...mapVersionOneFailureToFields({ failure })] });

const mapVersionOneFailureToDetails = (request: {
  readonly failure: VersionOneLoadFailure;
}): LoadFailureDetails => {
  const { failure } = request;
  if (failure.kind !== "runner-failed") return [mapEachVersionOneFailureToDetail(failure)];
  const { failures, ...runner } = failure;
  const [first, ...rest] = failures;
  return [
    mapEachVersionOneFailureToDetail({ ...runner, failure: first }),
    ...rest.map((each) => mapEachVersionOneFailureToDetail({ ...runner, failure: each })),
  ];
};

type PrintedFailure = UpgradeLoadFailure | SymptomUnheld;

const mapUpgradeLoadFailureToDetails = (request: {
  readonly failure: PrintedFailure;
}): LoadFailureDetails => {
  const { failure } = request;
  return isVersionOneLoadFailure(failure)
    ? mapVersionOneFailureToDetails({ failure })
    : mapLoadFailureToDetails({ failure });
};

export const mapUpgradeLoadFailureToDetail = (request: {
  readonly failure: UpgradeLoadFailure;
}): string => mapUpgradeLoadFailureToDetails(request).join("\n");

export const mapUpgradeLoadFailureToLines = (request: {
  readonly failure: PrintedFailure;
}): LoadFailureDetails =>
  mapDetailsToLoadFailureLines({ details: mapUpgradeLoadFailureToDetails(request) });

export const mapUpgradeLoadFailureToText = (request: {
  readonly failure: UpgradeLoadFailure;
}): string => mapDetailsToLoadFailureText({ details: mapUpgradeLoadFailureToDetails(request) });
