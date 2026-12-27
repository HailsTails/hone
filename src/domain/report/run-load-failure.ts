import type { CatalogueFailure } from "../language-layer/catalogue-failure.ts";
import type { HoneRecordsFailure } from "../records/hone-records-failure.ts";
import type { BaseRefusal, RevisionWithoutMergeBase } from "../repository/base-refusal.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";
import type { RuleSetsFailure } from "../rule-set/rule-sets-failure.ts";
import type { EngineFailure } from "../runner/engine-failure.ts";
import type { CheckChoiceRefusal } from "../settings/check-choices.ts";
import type { SettingsRefusal } from "../settings/settings-refusal.ts";
import type { LoadFailure, VersionTwoLoadFailure } from "./load-failure.ts";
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
  | CatalogueFailure
  | UpgradeNeeded;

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
  | UpgradeNeeded
  | MeasurementFault;

export type RunLoadFailure =
  | { readonly context: "records"; readonly failure: HoneRecordsFailure }
  | { readonly context: "settings"; readonly failure: SettingsRefusal }
  | { readonly context: "engines"; readonly failure: EngineFailure }
  | { readonly context: "change"; readonly failure: BaseRefusal }
  | { readonly context: "rule-sets"; readonly failure: RuleSetsFailure }
  | { readonly context: "catalogue"; readonly failure: CatalogueFailure }
  | { readonly context: "shared"; readonly failure: SharedLoadFailure };

type SourceKind = RunLoadFailureSource["kind"];

type SourceOfKind<Kind extends SourceKind> = Extract<RunLoadFailureSource, { readonly kind: Kind }>;

type RunLoadFailureCreators = {
  readonly [Kind in SourceKind]: (request: {
    readonly source: SourceOfKind<Kind>;
  }) => RunLoadFailure;
};

const createChangeFailure = (request: { readonly source: BaseRefusal }): RunLoadFailure => ({
  context: "change",
  failure: request.source,
});

const createSettingsFailure = (request: { readonly source: SettingsRefusal }): RunLoadFailure => ({
  context: "settings",
  failure: request.source,
});

const createRecordsFailure = (request: {
  readonly source: HoneRecordsFailure;
}): RunLoadFailure => ({
  context: "records",
  failure: request.source,
});

const createRuleSetsFailure = (request: { readonly source: RuleSetsFailure }): RunLoadFailure => ({
  context: "rule-sets",
  failure: request.source,
});

const createCatalogueFailure = (request: {
  readonly source: CatalogueFailure;
}): RunLoadFailure => ({
  context: "catalogue",
  failure: request.source,
});

const createSharedFailure = (request: { readonly source: SharedLoadFailure }): RunLoadFailure => ({
  context: "shared",
  failure: request.source,
});

const RUN_LOAD_FAILURE_CREATORS: RunLoadFailureCreators = {
  "revision-without-merge-base": createChangeFailure,
  "selection-absent": mapVersionOneSourceToFailure,
  "unknown-discipline": mapVersionOneSourceToFailure,
  "unknown-clause": mapVersionOneSourceToFailure,
  "judgement-clause-selected": mapVersionOneSourceToFailure,
  "judgement-clause-listed": mapVersionOneSourceToFailure,
  "duplicate-clause": mapVersionOneSourceToFailure,
  "runner-missing": mapVersionOneSourceToFailure,
  "runner-invalid": mapVersionOneSourceToFailure,
  "runner-failed": mapVersionOneSourceToFailure,
  "unknown-check": createSettingsFailure,
  "review-only-listed": createSettingsFailure,
  "engine-not-allowed": createSettingsFailure,
  "duplicate-check": createSettingsFailure,
  "checks-run-together": createSettingsFailure,
  "check-settings-refused": createSettingsFailure,
  "forfeiture-override-refused": createSettingsFailure,
  "check-settings-differ": createSettingsFailure,
  "convention-undeclared": createSettingsFailure,
  "records-folder": createRecordsFailure,
  "records-documents": createRecordsFailure,
  "rule-sets-share-a-check": createRuleSetsFailure,
  "unknown-rule-set": createRuleSetsFailure,
  "rule-set-invalid": createRuleSetsFailure,
  "rule-set-not-upgraded": createRuleSetsFailure,
  "rule-set-half-upgraded": createRuleSetsFailure,
  "arguments-invalid": createSharedFailure,
  "install-root-unresolvable": createSharedFailure,
  "file-unreadable": createSharedFailure,
  "file-malformed": createSharedFailure,
  "file-unwritable": createSharedFailure,
  "unsupported-version": createSharedFailure,
  "reserved-rule-set-name": createSharedFailure,
  "rule-set-name-collision": createSharedFailure,
  "item-facts-in-page": createSharedFailure,
  "mechanism-not-allowed": createSharedFailure,
  "piece-missing": createSharedFailure,
  "git-failed": createSharedFailure,
  "config-root-untracked": createSharedFailure,
  "unexpected-error": createSharedFailure,
  "upgrade-needed": createSharedFailure,
  "catalogue-not-read": createCatalogueFailure,
  "symptom-unheld": createCatalogueFailure,
};

export const createRunLoadFailure = <Kind extends SourceKind>(request: {
  readonly source: SourceOfKind<Kind> & { readonly kind: Kind };
}): RunLoadFailure => {
  const create: RunLoadFailureCreators[Kind] = RUN_LOAD_FAILURE_CREATORS[request.source.kind];
  return create(request);
};
