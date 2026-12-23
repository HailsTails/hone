import type { CommandLineFailure } from "../command-line/command-line-failure.ts";
import type { RecordsSplitFault } from "../records/discipline-exceptions/exceptions-file-fault.ts";
import type { RepositoryFailure } from "../repository/repository-failure.ts";
import type { EngineId } from "../rule-set/identifier-types.ts";
import type { RuleSetLayoutFailure, RuleSetsFailure } from "../rule-set/rule-sets-failure.ts";
import type { RunnerFailures } from "../runner/runner-failure.ts";
import type { RunnerModuleFault } from "../runner/runner-module-fault.ts";
import type { RuleSetNameFailure } from "../settings/settings-file-failure.ts";
import type { MalformedDetail } from "./malformed-detail.ts";

export type LoadFailure =
  | { readonly kind: "file-unreadable"; readonly path: string; readonly detail: string }
  | { readonly kind: "file-malformed"; readonly path: string; readonly detail: MalformedDetail }
  | { readonly kind: "file-unwritable"; readonly path: string; readonly detail: string }
  | { readonly kind: "why-chains-required"; readonly path: string }
  | { readonly kind: "records-in-both-layouts"; readonly path: string; readonly folder: string }
  | {
      readonly kind: "records-unsplittable";
      readonly path: string;
      readonly fault: RecordsSplitFault;
    }
  | { readonly kind: "unsupported-version"; readonly path: string; readonly found: unknown }
  | {
      readonly kind: "duplicate-clause";
      readonly address: string;
      readonly prefixedAddress: string;
    }
  | { readonly kind: "unknown-discipline"; readonly address: string }
  | { readonly kind: "unknown-clause"; readonly address: string }
  | { readonly kind: "judgement-clause-selected"; readonly address: string }
  | { readonly kind: "judgement-clause-listed"; readonly address: string }
  | {
      readonly kind: "mechanism-not-allowed";
      readonly address: string;
      readonly mechanism: EngineId;
    }
  | { readonly kind: "runner-missing"; readonly mechanism: EngineId }
  | {
      readonly kind: "runner-invalid";
      readonly mechanism: EngineId;
      readonly fault: RunnerModuleFault;
    }
  | { readonly kind: "piece-missing"; readonly address: string; readonly mechanism: EngineId }
  | { readonly kind: "item-facts-in-page"; readonly path: string }
  | { readonly kind: "selection-absent"; readonly repo: string }
  | {
      readonly kind: "runner-failed";
      readonly mechanism: EngineId;
      readonly failures: RunnerFailures;
    }
  | RuleSetsFailure
  | RuleSetNameFailure
  | RepositoryFailure
  | Exclude<CommandLineFailure, { readonly kind: "not-ready-yet" }>;

type CatalogueFileFailure = Extract<
  LoadFailure,
  {
    readonly kind:
      | "file-unreadable"
      | "file-malformed"
      | "unsupported-version"
      | "item-facts-in-page";
  }
>;

export type CatalogueReadFailure = CatalogueFileFailure | RuleSetLayoutFailure;

type RemovedKind = "why-chains-required" | "records-in-both-layouts" | "records-unsplittable";

export type VersionTwoLoadFailure = Exclude<LoadFailure, { readonly kind: RemovedKind }>;
