import type { RunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import { onOneLine } from "../printed-text.ts";
import { mapBaseRefusalToFields } from "./base-refusal-fields.ts";
import { mapEngineFailureToFields } from "./engine-failure-fields.ts";
import { mapDetailToLoadFailureLine } from "./load-failure-text.ts";
import { mapHoneRecordsFailureToFields } from "./records-failure-fields.ts";
import { mapSettingsRefusalToFields } from "./settings-refusal-fields.ts";
import { mapSharedLoadFailureToFields } from "./shared-load-failure-fields.ts";

type Context = RunLoadFailure["context"];

type ContextFailure<Each extends Context> = Extract<RunLoadFailure, { readonly context: Each }>;

type ContextFields = {
  readonly [Each in Context]: (request: {
    readonly failure: ContextFailure<Each>;
    readonly upgradeCommand: string | undefined;
  }) => readonly string[];
};

const CONTEXT_FIELDS: ContextFields = {
  records: ({ failure }) => mapHoneRecordsFailureToFields({ failure: failure.failure }),
  settings: ({ failure }) => mapSettingsRefusalToFields({ failure: failure.failure }),
  engines: ({ failure }) => mapEngineFailureToFields({ failure: failure.failure }),
  change: ({ failure }) => mapBaseRefusalToFields({ failure: failure.failure }),
  shared: ({ failure, upgradeCommand }) =>
    mapSharedLoadFailureToFields({ failure: failure.failure, upgradeCommand }),
};

const mapRunLoadFailureToFields = <Each extends Context>(request: {
  readonly failure: ContextFailure<Each> & { readonly context: Each };
  readonly upgradeCommand: string | undefined;
}): readonly string[] => {
  const mapContextToFields: ContextFields[Each] = CONTEXT_FIELDS[request.failure.context];
  return mapContextToFields(request);
};

type RunLoadFailures = readonly [RunLoadFailure, ...RunLoadFailure[]];

const mapRunLoadFailureToEachFailure = (failure: RunLoadFailure): RunLoadFailures => {
  if (failure.context !== "engines" || failure.failure.kind !== "engine-failed") return [failure];
  const engineFailure = failure.failure;
  const [first, ...rest] = engineFailure.failures;
  return [
    { ...failure, failure: { ...engineFailure, failures: [first] } },
    ...rest.map((each): RunLoadFailure => ({
      ...failure,
      failure: { ...engineFailure, failures: [each] },
    })),
  ];
};

const mapEachFailureToLine = (request: {
  readonly failure: RunLoadFailure;
  readonly upgradeCommand: string | undefined;
}): string =>
  mapDetailToLoadFailureLine({
    detail: mapRunLoadFailureToFields(request)
      .map((text) => onOneLine({ text }))
      .join(" "),
  });

export const runLoadFailureLines = (request: {
  readonly failure: RunLoadFailure;
  readonly upgradeCommand: string | undefined;
}): readonly [string, ...string[]] => {
  const [first, ...rest] = mapRunLoadFailureToEachFailure(request.failure);
  const { upgradeCommand } = request;
  return [
    mapEachFailureToLine({ failure: first, upgradeCommand }),
    ...rest.map((failure) => mapEachFailureToLine({ failure, upgradeCommand })),
  ];
};

export const runLoadFailureLine = (request: {
  readonly failure: RunLoadFailure;
  readonly upgradeCommand: string | undefined;
}): string => runLoadFailureLines(request).join(" ");
