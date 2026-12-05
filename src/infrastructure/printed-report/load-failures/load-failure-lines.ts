import type { RunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import { onOneLine } from "../printed-text.ts";
import { mapBaseRefusalToFields } from "./base-refusal-fields.ts";
import { mapCheckChoiceRefusalToFields } from "./check-choice-refusal-fields.ts";
import { mapEngineFailureToFields } from "./engine-failure-fields.ts";
import { mapHoneRecordsFailureToFields } from "./records-failure-fields.ts";
import { mapSharedLoadFailureToFields } from "./shared-load-failure-fields.ts";

type Context = RunLoadFailure["context"];

type ContextFailure<Each extends Context> = Extract<RunLoadFailure, { readonly context: Each }>;

type ContextFields = {
  readonly [Each in Context]: (request: {
    readonly failure: ContextFailure<Each>;
    readonly upgradeCommand: string | undefined;
  }) => readonly string[];
};

const LOAD_FAILURE_LEAD = "load failure:";

const CONTEXT_FIELDS: ContextFields = {
  records: ({ failure }) => mapHoneRecordsFailureToFields({ failure: failure.failure }),
  settings: ({ failure }) => mapCheckChoiceRefusalToFields({ failure: failure.failure }),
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

export const runLoadFailureLine = (request: {
  readonly failure: RunLoadFailure;
  readonly upgradeCommand: string | undefined;
}): string =>
  [
    LOAD_FAILURE_LEAD,
    ...mapRunLoadFailureToFields(request).map((text) => onOneLine({ text })),
  ].join(" ");
