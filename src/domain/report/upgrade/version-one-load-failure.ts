import type { RecordsSplitFault } from "../../records/upgrade/discipline-exceptions/exceptions-file-fault.ts";
import type { EngineId } from "../../rule-set/identifier-types.ts";
import type { RunnerFailures } from "../../runner/runner-failure.ts";
import type { RunLoadFailure, RunLoadFailureSource } from "../run-load-failure.ts";

export type VersionOneSelectionFailure =
  | {
      readonly kind: "mechanism-not-allowed";
      readonly address: string;
      readonly mechanism: EngineId;
    }
  | { readonly kind: "piece-missing"; readonly address: string; readonly mechanism: EngineId };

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
  | VersionOneSelectionFailure;

export type VersionOneRunFailure = Exclude<
  VersionOneLoadFailure,
  { readonly kind: "records-in-both-layouts" | "records-unsplittable" }
>;

export type VersionOneFailureSource = Extract<
  RunLoadFailureSource,
  {
    readonly kind:
      | "selection-absent"
      | "unknown-discipline"
      | "unknown-clause"
      | "judgement-clause-selected"
      | "judgement-clause-listed"
      | "duplicate-clause"
      | "runner-missing"
      | "runner-failed";
  }
>;

export const mapVersionOneSourceToFailure = (request: {
  readonly source: VersionOneFailureSource;
}): RunLoadFailure => {
  const { source } = request;
  switch (source.kind) {
    case "selection-absent":
      return { context: "settings", failure: { kind: "config-absent", repo: source.repo } };
    case "unknown-discipline":
    case "unknown-clause":
      return { context: "settings", failure: { kind: "unknown-check", address: source.address } };
    case "judgement-clause-selected":
    case "judgement-clause-listed":
      return {
        context: "settings",
        failure: { kind: "review-only-listed", address: source.address },
      };
    case "duplicate-clause":
      return {
        context: "settings",
        failure: {
          kind: "duplicate-check",
          key: "checks",
          address: source.address,
          prefixedAddress: source.prefixedAddress,
        },
      };
    case "runner-missing":
      return { context: "engines", failure: { kind: "engine-missing", engine: source.mechanism } };
    case "runner-failed":
      return {
        context: "engines",
        failure: { kind: "engine-failed", engine: source.mechanism, failures: source.failures },
      };
  }
};
