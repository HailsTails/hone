import type { Engine, Symptom } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { ChangedFiles } from "../../../domain/repository/changed-files.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { VendoredChanges } from "../../../domain/repository/vendored-changes.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import type {
  BoundCheckHit,
  BoundCheckMeasurement,
  BoundCheckException,
} from "../../../domain/runner/check-observations.ts";
import type {
  AnsweredFile,
  ChecksProjectionProblem,
  BoundFilesWithoutTypes,
  MisnamedRuleId,
} from "../../../domain/runner/checks-run-report.ts";
import type { NotIncludedCause } from "../../../domain/runner/projection-cause.ts";
import type { StaleProjectionState } from "../../../domain/runner/runner-result-types.ts";
import type { UnprojectedFolderReport } from "../../../domain/runner/unprojected-folder.ts";
import type { AssessingRun } from "../../../domain/settings/assessment.ts";
import type { GeneratedFiles, Layer } from "../../../domain/settings/conventions.ts";
import type { EslintConfigLookup } from "../../../domain/settings/eslint-config-lookup.ts";
import type { FolderFixtures } from "../../../domain/settings/folder-fixtures.ts";
import type { TestFiles } from "../../../domain/settings/test-files.ts";
import type { ProjectionKind } from "../settings/settings-file-format.ts";

export type EngineCheck = {
  readonly name: string;
  readonly symptom: Pick<Symptom, "ruleSet" | "name" | "title">;
  readonly engines: readonly Engine[];
};

export type NamedEngineRunRequest = {
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly files: readonly RepoPath[];
  readonly trackedPaths: readonly RepoPath[];
  readonly uncheckedPaths: readonly RepoPath[];
  readonly answered: readonly AnsweredFile[];
  readonly declaredConfigRoots: readonly RepoPath[];
  readonly declaredConfigLookup: EslintConfigLookup | undefined;
  readonly testFiles: TestFiles;
  readonly layers: readonly Layer[];
  readonly generated: readonly GeneratedFiles[];
  readonly fixtures: readonly FolderFixtures[];
  readonly readChangedFiles: () => ChangedFiles;
  readonly bindings: readonly CheckBinding[];
  readonly typedChecks?: AssessingRun | undefined;
  readonly checks?: readonly EngineCheck[];
};

export type NamedEslintRunRequest = NamedEngineRunRequest & {
  readonly projectionKind: ProjectionKind;
};

export type NamedWalkerRunRequest = NamedEngineRunRequest & {
  readonly readVendoredChanges: () => VendoredChanges;
};

export type NamedEngineProjection =
  | { readonly projection: "none" }
  | { readonly projection: "current" }
  | { readonly projection: "current-with-file"; readonly projectionFile: RepoPath }
  | {
      readonly projection: StaleProjectionState;
      readonly projectionFile: RepoPath;
    }
  | {
      readonly projection: "not-included";
      readonly projectionFile: RepoPath;
      readonly cause: NotIncludedCause;
    };

type EngineCoverage =
  | {
      readonly kind: "scoped";
      readonly candidateFiles: readonly RepoPath[];
      readonly inapplicable: readonly BoundCheckMeasurement[];
    }
  | { readonly kind: "scope-unavailable" };

export type NamedEngineRun = NamedEngineProjection & {
  readonly engine: EngineId;
  readonly comparedOutputs: readonly RepoPath[];
  readonly coverage: EngineCoverage;
  readonly coverableKinds: readonly BoundCheckException["kind"][];
  readonly misnamedRuleIds: readonly MisnamedRuleId[];
  readonly slices: readonly ChecksProjectionProblem[];
  readonly unprojectedFolders: readonly UnprojectedFolderReport[];
  readonly withoutTypes?: readonly BoundFilesWithoutTypes[];
  readonly hits: readonly BoundCheckHit[];
  readonly nativeExceptions: readonly BoundCheckException[];
  readonly measured: readonly BoundCheckMeasurement[];
};

export type NamedEngineMeasurement = {
  readonly report: NamedEngineRun;
  readonly unappliedSlices: readonly RepoPath[];
};
