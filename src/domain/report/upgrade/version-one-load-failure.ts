import type { LoadFailure } from "../../command-line/load-failure.ts";
import type { RecordsSplitFault } from "../../records/upgrade/discipline-exceptions/exceptions-file-fault.ts";
import type { EngineId } from "../../rule-set/identifier-types.ts";
import type { RunnerFailures } from "../../runner/runner-failure.ts";

export type VersionOneLoadFailure =
  | { readonly kind: "records-in-both-layouts"; readonly path: string; readonly folder: string }
  | {
      readonly kind: "records-unsplittable";
      readonly path: string;
      readonly fault: RecordsSplitFault;
    }
  | {
      readonly kind: "duplicate-clause";
      readonly address: string;
      readonly prefixedAddress: string;
    }
  | { readonly kind: "unknown-discipline"; readonly address: string }
  | { readonly kind: "unknown-clause"; readonly address: string }
  | { readonly kind: "judgement-clause-selected"; readonly address: string }
  | { readonly kind: "judgement-clause-listed"; readonly address: string }
  | { readonly kind: "runner-missing"; readonly mechanism: EngineId }
  | { readonly kind: "selection-absent"; readonly repo: string }
  | {
      readonly kind: "runner-failed";
      readonly mechanism: EngineId;
      readonly failures: RunnerFailures;
    }
  | {
      readonly kind: "mechanism-not-allowed";
      readonly address: string;
      readonly mechanism: EngineId;
    }
  | { readonly kind: "piece-missing"; readonly address: string; readonly mechanism: EngineId };

export type UpgradeLoadFailure = LoadFailure | VersionOneLoadFailure;

const VERSION_ONE_FAILURE_KINDS = {
  "records-in-both-layouts": true,
  "records-unsplittable": true,
  "duplicate-clause": true,
  "unknown-discipline": true,
  "unknown-clause": true,
  "judgement-clause-selected": true,
  "judgement-clause-listed": true,
  "runner-missing": true,
  "selection-absent": true,
  "runner-failed": true,
  "mechanism-not-allowed": true,
  "piece-missing": true,
} as const satisfies Readonly<Record<VersionOneLoadFailure["kind"], true>>;

export const isVersionOneLoadFailure = (failure: {
  readonly kind: string;
}): failure is VersionOneLoadFailure => Object.hasOwn(VERSION_ONE_FAILURE_KINDS, failure.kind);
