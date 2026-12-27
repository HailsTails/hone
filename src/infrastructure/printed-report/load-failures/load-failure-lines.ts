import type { RunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import { onOneLine } from "../printed-text.ts";
import { mapVersionOneSelectionFailureToFields } from "../upgrade/version-one-selection-fields.ts";
import { mapBaseRefusalToFields } from "./base-refusal-fields.ts";
import { mapCatalogueFailureToFields } from "./catalogue-failure-fields.ts";
import { mapCommandLineFailureToFields } from "./command-line-failure-fields.ts";
import { mapContentFileFailureToFields } from "./content-file-failure-fields.ts";
import {
  type EachEngineFailure,
  mapEngineFailureToEachFailure,
  mapEngineFailureToFields,
} from "./engine-failure-fields.ts";
import { mapFailureToFields } from "./failure-fields-table.ts";
import { MEASUREMENT_FAULT_FIELDS } from "./measurement-fault-fields.ts";
import { mapProjectionFailureToFields } from "./projection-failure-fields.ts";
import { mapHoneRecordsFailureToFields } from "./records-failure-fields.ts";
import { mapRepositoryFailureToFields } from "./repository-failure-fields.ts";
import { mapRuleSetsFailureToFields } from "./rule-sets-failure-fields.ts";
import { mapSettingsRefusalToFields } from "./settings-refusal-fields.ts";

type EachRunLoadFailure =
  | Exclude<RunLoadFailure, { readonly context: "engines" }>
  | { readonly context: "engines"; readonly failure: EachEngineFailure };

type Context = EachRunLoadFailure["context"];

type ContextFailure<Each extends Context> = Extract<EachRunLoadFailure, { readonly context: Each }>;

type ContextFields = {
  readonly [Each in Context]: (request: {
    readonly failure: ContextFailure<Each>;
    readonly upgradeCommand: string | undefined;
  }) => readonly string[];
};

const CONTEXT_FIELDS: ContextFields = {
  records: ({ failure }) => mapHoneRecordsFailureToFields({ failure: failure.failure }),
  settings: ({ failure, upgradeCommand }) =>
    mapSettingsRefusalToFields({ failure: failure.failure, upgradeCommand }),
  engines: ({ failure }) => mapEngineFailureToFields({ failure: failure.failure }),
  change: ({ failure }) => mapBaseRefusalToFields({ failure: failure.failure }),
  repository: ({ failure }) => mapRepositoryFailureToFields({ failure: failure.failure }),
  "command-line": ({ failure }) => mapCommandLineFailureToFields({ failure: failure.failure }),
  files: ({ failure, upgradeCommand }) =>
    mapContentFileFailureToFields({ failure: failure.failure, upgradeCommand }),
  "rule-sets": ({ failure, upgradeCommand }) =>
    mapRuleSetsFailureToFields({ failure: failure.failure, upgradeCommand }),
  catalogue: ({ failure, upgradeCommand }) =>
    mapCatalogueFailureToFields({ failure: failure.failure, upgradeCommand }),
  projection: ({ failure }) => mapProjectionFailureToFields({ failure: failure.failure }),
  measurement: ({ failure }) =>
    mapFailureToFields({ table: MEASUREMENT_FAULT_FIELDS, wording: { failure: failure.failure } }),
  "version-one": ({ failure }) =>
    mapVersionOneSelectionFailureToFields({ failure: failure.failure }),
};

const mapRunLoadFailureToFields = <Each extends Context>(request: {
  readonly failure: ContextFailure<Each> & { readonly context: Each };
  readonly upgradeCommand: string | undefined;
}): readonly string[] => {
  const mapContextToFields: ContextFields[Each] = CONTEXT_FIELDS[request.failure.context];
  return mapContextToFields(request);
};

type EachRunLoadFailures = readonly [EachRunLoadFailure, ...EachRunLoadFailure[]];

const mapRunLoadFailureToEachFailure = (failure: RunLoadFailure): EachRunLoadFailures => {
  if (failure.context !== "engines") return [failure];
  const [first, ...rest] = mapEngineFailureToEachFailure(failure.failure);
  return [
    { context: "engines", failure: first },
    ...rest.map((each): EachRunLoadFailure => ({ context: "engines", failure: each })),
  ];
};

export const mapDetailToLoadFailureLine = (request: { readonly detail: string }): string =>
  `load failure: ${request.detail}`;

const mapEachFailureToDetail = (request: {
  readonly failure: EachRunLoadFailure;
  readonly upgradeCommand: string | undefined;
}): string =>
  mapRunLoadFailureToFields(request)
    .map((text) => onOneLine({ text }))
    .join(" ");

export const mapRunLoadFailureToDetails = (request: {
  readonly failure: RunLoadFailure;
  readonly upgradeCommand: string | undefined;
}): readonly [string, ...string[]] => {
  const [first, ...rest] = mapRunLoadFailureToEachFailure(request.failure);
  const { upgradeCommand } = request;
  return [
    mapEachFailureToDetail({ failure: first, upgradeCommand }),
    ...rest.map((failure) => mapEachFailureToDetail({ failure, upgradeCommand })),
  ];
};

export const mapRunLoadFailureToLines = (request: {
  readonly failure: RunLoadFailure;
  readonly upgradeCommand: string | undefined;
}): readonly [string, ...string[]] => {
  const [first, ...rest] = mapRunLoadFailureToDetails(request);
  return [
    mapDetailToLoadFailureLine({ detail: first }),
    ...rest.map((detail) => mapDetailToLoadFailureLine({ detail })),
  ];
};
