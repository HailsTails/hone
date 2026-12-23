import type { SharedCheck } from "../language-layer/rule-sets-in-effect.ts";
import type { RecordsSplitFault } from "../records/discipline-exceptions/exceptions-file-fault.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";
import type { EngineId } from "../rule-set/identifier-types.ts";
import type { RuleSetFault } from "../rule-set/rule-set-fault.ts";
import type { RunnerFailures } from "../runner/runner-failure.ts";
import type { RunnerModuleFault } from "../runner/runner-module-fault.ts";
import type { ArgumentProblem } from "./argument-problem.ts";
import type { GitFailedDetail } from "./git-failed-detail.ts";
import type { InstallRootCause } from "./install-root-cause.ts";
import type { MalformedDetail } from "./malformed-detail.ts";
import type { ParserText } from "./parser-text.ts";
import type { UnreadableDetail } from "./unreadable-detail.ts";

export type LoadFailure =
  | { readonly kind: "arguments-invalid"; readonly problem: ArgumentProblem }
  | {
      readonly kind: "install-root-unresolvable";
      readonly url: string;
      readonly cause: InstallRootCause;
    }
  | { readonly kind: "file-unreadable"; readonly path: string; readonly detail: UnreadableDetail }
  | { readonly kind: "file-malformed"; readonly path: string; readonly detail: MalformedDetail }
  | { readonly kind: "file-unwritable"; readonly path: string; readonly detail: ParserText<"node"> }
  | { readonly kind: "why-chains-required"; readonly path: string }
  | { readonly kind: "records-in-both-layouts"; readonly path: string; readonly folder: string }
  | {
      readonly kind: "records-unsplittable";
      readonly path: string;
      readonly fault: RecordsSplitFault;
    }
  | { readonly kind: "unsupported-version"; readonly path: string; readonly found: unknown }
  | { readonly kind: "reserved-rule-set-name"; readonly name: string }
  | { readonly kind: "rule-set-name-collision"; readonly name: string; readonly other: string }
  | SharedCheck
  | {
      readonly kind: "duplicate-clause";
      readonly address: string;
      readonly prefixedAddress: string;
    }
  | { readonly kind: "unknown-rule-set"; readonly name: string }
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
  | { readonly kind: "rule-set-invalid"; readonly path: string; readonly fault: RuleSetFault }
  | { readonly kind: "rule-set-not-upgraded"; readonly path: string }
  | { readonly kind: "item-facts-in-page"; readonly path: string }
  | {
      readonly kind: "rule-set-half-upgraded";
      readonly path: string;
      readonly files: readonly string[];
    }
  | { readonly kind: "git-failed"; readonly detail: GitFailedDetail }
  | { readonly kind: "config-root-untracked"; readonly root: RepoPath }
  | { readonly kind: "selection-absent"; readonly repo: string }
  | { readonly kind: "unexpected-error"; readonly detail: string }
  | {
      readonly kind: "runner-failed";
      readonly mechanism: EngineId;
      readonly failures: RunnerFailures;
    };

export type CatalogueReadFailure = Extract<
  LoadFailure,
  {
    readonly kind:
      | "file-unreadable"
      | "file-malformed"
      | "unsupported-version"
      | "item-facts-in-page"
      | "rule-set-not-upgraded"
      | "rule-set-invalid";
  }
>;

type RemovedKind = "why-chains-required" | "records-in-both-layouts" | "records-unsplittable";

export type VersionTwoLoadFailure = Exclude<LoadFailure, { readonly kind: RemovedKind }>;
