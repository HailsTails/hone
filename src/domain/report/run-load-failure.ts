import type { SymptomUnheld } from "../language-layer/rule-content.ts";
import type { HoneRecordsFailure } from "../records/hone-records-failure.ts";
import type { BaseRefusal, RevisionWithoutMergeBase } from "../repository/base-refusal.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";
import type { RuleSetsFailure } from "../rule-set/rule-sets-failure.ts";
import type { EngineFailure } from "../runner/engine-failure.ts";
import type { CheckChoiceRefusal } from "../settings/check-choices.ts";
import type { SettingsRefusal } from "../settings/settings-refusal.ts";
import type { CatalogueReadFailure, LoadFailure, VersionTwoLoadFailure } from "./load-failure.ts";
import type { MeasurementFault } from "./measurement-fault.ts";
import type { MissingProjection, RunProjectionProblem } from "./run-report.ts";
import { mapVersionOneSourceToFailure } from "./version-one-load-failure.ts";

type KeptKind =
  | "arguments-invalid"
  | "install-root-unresolvable"
  | "file-unreadable"
  | "file-malformed"
  | "file-unwritable"
  | "unsupported-version"
  | "reserved-rule-set-name"
  | "rule-set-name-collision"
  | "item-facts-in-page"
  | "mechanism-not-allowed"
  | "piece-missing"
  | "git-failed"
  | "config-root-untracked"
  | "unexpected-error";

export type NotReadyYet = { readonly thing: "command"; readonly command: string };

export type CatalogueUnread =
  | { readonly reason: "absent" }
  | { readonly reason: "unreadable"; readonly failure: CatalogueReadFailure };

export type CatalogueNotRead = {
  readonly kind: "catalogue-not-read";
  readonly path: string;
  readonly reason: CatalogueUnread;
};

type OutdatedForms = readonly ["version-one-file", "layers-object-form"];

export type OutdatedForm = OutdatedForms[number];

export const OUTDATED_FORMS: OutdatedForms = ["version-one-file", "layers-object-form"];

export type UpgradeNeeded = {
  readonly kind: "upgrade-needed";
  readonly path: string;
  readonly outdated: OutdatedForm;
};

export type RunLoadFailureSource =
  | VersionTwoLoadFailure
  | RevisionWithoutMergeBase
  | CheckChoiceRefusal
  | HoneRecordsFailure
  | CatalogueNotRead
  | UpgradeNeeded
  | SymptomUnheld;

export type SharedLoadFailure =
  | Extract<LoadFailure, { readonly kind: KeptKind }>
  | { readonly kind: "config-absent"; readonly repo: string }
  | { readonly kind: "settings-in-both-versions"; readonly repo: string }
  | { readonly kind: "not-ready-yet"; readonly what: NotReadyYet }
  | {
      readonly kind: "file-unremovable";
      readonly file: RepoPath;
      readonly detail: string;
    }
  | {
      readonly kind: "projection-stale";
      readonly problem: RunProjectionProblem | MissingProjection;
      readonly projectCommand: string;
    }
  | CatalogueNotRead
  | UpgradeNeeded
  | SymptomUnheld
  | MeasurementFault;

export type RunLoadFailure =
  | { readonly context: "records"; readonly failure: HoneRecordsFailure }
  | { readonly context: "settings"; readonly failure: SettingsRefusal }
  | { readonly context: "engines"; readonly failure: EngineFailure }
  | { readonly context: "change"; readonly failure: BaseRefusal }
  | { readonly context: "rule-sets"; readonly failure: RuleSetsFailure }
  | { readonly context: "shared"; readonly failure: SharedLoadFailure };

export const createRunLoadFailure = (request: {
  readonly source: RunLoadFailureSource;
}): RunLoadFailure => {
  switch (request.source.kind) {
    case "revision-without-merge-base":
      return { context: "change", failure: request.source };
    case "selection-absent":
    case "unknown-discipline":
    case "unknown-clause":
    case "judgement-clause-selected":
    case "judgement-clause-listed":
    case "duplicate-clause":
    case "runner-missing":
    case "runner-invalid":
    case "runner-failed":
      return mapVersionOneSourceToFailure({ source: request.source });
    case "unknown-check":
    case "review-only-listed":
    case "engine-not-allowed":
    case "duplicate-check":
    case "checks-run-together":
    case "check-settings-refused":
    case "forfeiture-override-refused":
    case "check-settings-differ":
    case "convention-undeclared":
      return { context: "settings", failure: request.source };
    case "records-folder":
    case "records-documents":
      return { context: "records", failure: request.source };
    case "rule-sets-share-a-check":
    case "unknown-rule-set":
    case "rule-set-invalid":
    case "rule-set-not-upgraded":
    case "rule-set-half-upgraded":
      return { context: "rule-sets", failure: request.source };
    case "arguments-invalid":
    case "install-root-unresolvable":
    case "file-unreadable":
    case "file-malformed":
    case "file-unwritable":
    case "unsupported-version":
    case "reserved-rule-set-name":
    case "rule-set-name-collision":
    case "item-facts-in-page":
    case "mechanism-not-allowed":
    case "piece-missing":
    case "git-failed":
    case "config-root-untracked":
    case "unexpected-error":
    case "catalogue-not-read":
    case "upgrade-needed":
    case "symptom-unheld":
      return { context: "shared", failure: request.source };
  }
};
