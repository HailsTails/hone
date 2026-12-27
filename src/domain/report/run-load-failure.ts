import type { CommandLineFailure } from "../command-line/command-line-failure.ts";
import type { ContentFileFailure } from "../content-files/content-file-failure.ts";
import type { CatalogueFailure } from "../language-layer/catalogue-failure.ts";
import type { HoneRecordsFailure } from "../records/hone-records-failure.ts";
import type { BaseRefusal, RevisionWithoutMergeBase } from "../repository/base-refusal.ts";
import type { RepositoryFailure } from "../repository/repository-failure.ts";
import type { RuleSetsFailure } from "../rule-set/rule-sets-failure.ts";
import type { EngineFailure } from "../runner/engine-failure.ts";
import type { CheckChoiceRefusal } from "../settings/check-choices.ts";
import type { SettingsFileFailure } from "../settings/settings-file-failure.ts";
import type { SettingsRefusal } from "../settings/settings-refusal.ts";
import type { MeasurementFault } from "./measurement-fault.ts";
import type { ProjectionFailure } from "./projection-failure.ts";
import {
  mapVersionOneSourceToFailure,
  type VersionOneRunFailure,
  type VersionOneSelectionFailure,
} from "./upgrade/version-one-load-failure.ts";

export type RunLoadFailureSource =
  | VersionOneRunFailure
  | RuleSetsFailure
  | SettingsFileFailure
  | RepositoryFailure
  | CommandLineFailure
  | ContentFileFailure
  | EngineFailure
  | RevisionWithoutMergeBase
  | CheckChoiceRefusal
  | HoneRecordsFailure
  | CatalogueFailure;

export type RunLoadFailure =
  | { readonly context: "records"; readonly failure: HoneRecordsFailure }
  | { readonly context: "settings"; readonly failure: SettingsRefusal }
  | { readonly context: "engines"; readonly failure: EngineFailure }
  | { readonly context: "change"; readonly failure: BaseRefusal }
  | { readonly context: "repository"; readonly failure: RepositoryFailure }
  | { readonly context: "command-line"; readonly failure: CommandLineFailure }
  | { readonly context: "files"; readonly failure: ContentFileFailure }
  | { readonly context: "projection"; readonly failure: ProjectionFailure }
  | { readonly context: "measurement"; readonly failure: MeasurementFault }
  | { readonly context: "rule-sets"; readonly failure: RuleSetsFailure }
  | { readonly context: "catalogue"; readonly failure: CatalogueFailure }
  | { readonly context: "version-one"; readonly failure: VersionOneSelectionFailure };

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

const createRepositoryFailure = (request: {
  readonly source: RepositoryFailure;
}): RunLoadFailure => ({
  context: "repository",
  failure: request.source,
});

const createCommandLineFailure = (request: {
  readonly source: CommandLineFailure;
}): RunLoadFailure => ({
  context: "command-line",
  failure: request.source,
});

const createFilesFailure = (request: { readonly source: ContentFileFailure }): RunLoadFailure => ({
  context: "files",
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

const createVersionOneFailure = (request: {
  readonly source: VersionOneSelectionFailure;
}): RunLoadFailure => ({
  context: "version-one",
  failure: request.source,
});

const createEnginesFailure = (request: { readonly source: EngineFailure }): RunLoadFailure => ({
  context: "engines",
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
  "runner-failed": mapVersionOneSourceToFailure,
  "engine-missing": createEnginesFailure,
  "check-missing": createEnginesFailure,
  "engine-invalid": createEnginesFailure,
  "engine-failed": createEnginesFailure,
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
  "arguments-invalid": createCommandLineFailure,
  "install-root-unresolvable": createCommandLineFailure,
  "file-unreadable": createFilesFailure,
  "file-malformed": createFilesFailure,
  "file-unwritable": createFilesFailure,
  "symptom-catalogue-absent": createFilesFailure,
  "unsupported-version": createFilesFailure,
  "reserved-rule-set-name": createSettingsFailure,
  "rule-set-name-collision": createSettingsFailure,
  "item-facts-in-page": createFilesFailure,
  "mechanism-not-allowed": createVersionOneFailure,
  "piece-missing": createVersionOneFailure,
  "git-failed": createRepositoryFailure,
  "config-root-untracked": createRepositoryFailure,
  "unexpected-error": createCommandLineFailure,
  "not-ready-yet": createCommandLineFailure,
  "upgrade-needed": createSettingsFailure,
  "config-absent": createSettingsFailure,
  "settings-in-both-versions": createSettingsFailure,
  "catalogue-not-read": createCatalogueFailure,
  "symptom-unheld": createCatalogueFailure,
};

export const createRunLoadFailure = <Kind extends SourceKind>(request: {
  readonly source: SourceOfKind<Kind> & { readonly kind: Kind };
}): RunLoadFailure => {
  const create: RunLoadFailureCreators[Kind] = RUN_LOAD_FAILURE_CREATORS[request.source.kind];
  return create(request);
};
