import type {
  NamedEngineProjection,
  NamedEngineRun,
  NamedEngineRunRequest,
} from "../../../../application/ports/engine/engine-run.ts";
import type { CheckAddressText } from "../../../../domain/language-layer/check-address-text.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../domain/result.ts";
import type { SourceCase } from "../../../../domain/rule-set/rule-set-types.ts";
import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import type {
  CheckHit,
  CheckMeasurement,
  CheckNativeException,
} from "../../../../domain/runner/check-observations.ts";
import type {
  FilesWithoutTypes,
  ProjectionEntry,
} from "../../../../domain/runner/checks-run-report.ts";
import type { RunnerFailures } from "../../../../domain/runner/runner-failure.ts";
import type { CheckCaseVerdict } from "../../../../domain/runner/runner-result-types.ts";
import type { SettingsFileName } from "../../../../domain/settings/settings-file.ts";

export type ChecksRunProjection =
  | { readonly projection: "current"; readonly projectionFile?: RepoPath }
  | Exclude<NamedEngineProjection, { readonly projection: "current" | "current-with-file" }>;

export type NamedChecksRunReport = ChecksRunProjection & {
  readonly inapplicable: readonly CheckMeasurement[];
  readonly hits: readonly CheckHit[];
  readonly measured: readonly CheckMeasurement[];
  readonly nativeExceptions: readonly CheckNativeException[];
  readonly withoutTypes?: readonly FilesWithoutTypes[];
} & Omit<
    NamedEngineRun,
    | "mechanism"
    | "coverableKinds"
    | "comparedOutputs"
    | "coverage"
    | "hits"
    | "measured"
    | "nativeExceptions"
    | "withoutTypes"
    | keyof ChecksRunProjection
  >;

export type ProjectedRunNames = {
  readonly settingsFile: SettingsFileName;
  readonly configuration: RepoPath;
  readonly ruleIds: ReadonlyMap<CheckAddressText, string>;
  readonly packageFiles: readonly RepoPath[];
};

export type ProjectedRunMeasurement = {
  readonly report: NamedChecksRunReport;
  readonly unappliedSlices: readonly RepoPath[];
};

export type NamedConfigurationRun = (request: {
  readonly run: NamedEngineRunRequest;
  readonly names: ProjectedRunNames;
}) => Promise<Result<ProjectedRunMeasurement, RunnerFailures>>;

export type NamedChecksRunner<Request extends NamedEngineRunRequest = NamedEngineRunRequest> = {
  readonly run: (request: Request) => Promise<Result<NamedChecksRunReport, RunnerFailures>>;
  readonly conform: (request: {
    readonly bindings: readonly CheckBinding[];
    readonly cases: readonly SourceCase[];
  }) => Promise<Result<readonly CheckCaseVerdict[], RunnerFailures>>;
  readonly project: (
    request: Request,
  ) => Promise<Result<readonly ProjectionEntry[], RunnerFailures>>;
};
