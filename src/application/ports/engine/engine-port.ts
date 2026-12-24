import type { RunFailureSource } from "../../../domain/report/run-failure.ts";
import type { Result } from "../../../domain/result.ts";
import type { SourceCase } from "../../../domain/rule-set/rule-set-types.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import type { ProjectionEntry } from "../../../domain/runner/checks-run-report.ts";
import type { CheckConformanceFailure } from "../../../domain/runner/conformance-types.ts";
import type { RunnerFailures } from "../../../domain/runner/runner-failure.ts";
import type { ProjectionKind } from "../settings/settings-file-format.ts";
import type { NamedEngineRun, NamedEngineRunRequest } from "./engine-run.ts";
import type { RunnerLocation } from "./runner-location.ts";
import type { RunnerCall } from "./runner-module.ts";

export type NamedConformancePort = {
  readonly load: (
    request: RunnerLocation,
  ) => Promise<Result<{ readonly conform: RunnerCall }, NamedEngineFailure>>;
  readonly conform: (request: {
    readonly binding: CheckBinding;
    readonly cases: readonly SourceCase[];
    readonly runner: { readonly conform: RunnerCall };
  }) => Promise<Result<readonly CheckConformanceFailure[], RunnerFailures>>;
};

export type NamedEngineFailure = Extract<
  RunFailureSource,
  { readonly kind: "runner-invalid" | "runner-failed" }
>;

export type LoadedEngine = {
  readonly run: (
    request: NamedEngineRunRequest,
  ) => Promise<Result<NamedEngineRun, NamedEngineFailure>>;
  readonly project: (
    request: NamedEngineRunRequest,
  ) => Promise<Result<readonly ProjectionEntry[], NamedEngineFailure>>;
};

export type NamedEngineLocation = Omit<RunnerLocation, "mechanism"> &
  (
    | { readonly mechanism: Exclude<RunnerLocation["mechanism"], "eslint"> }
    | { readonly mechanism: "eslint"; readonly projectionKind: ProjectionKind }
  );

export type NamedEnginePort = {
  readonly load: (
    request: NamedEngineLocation,
  ) => Promise<Result<LoadedEngine, NamedEngineFailure>>;
};
