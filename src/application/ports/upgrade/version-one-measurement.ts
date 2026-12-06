import type { CheckAddressText } from "../../../domain/language-layer/check-address-text.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { VersionOneProjectionFileName } from "../../../domain/settings/settings-file-name-types.ts";
import type { NamedEngineFailure } from "../engine/engine-port.ts";
import type { NamedEngineRun, NamedEngineRunRequest } from "../engine/engine-run.ts";

export type CheckedVersionOneProjection = {
  readonly settingsFile: string;
  readonly projectionFile: RepoPath | VersionOneProjectionFileName;
  readonly packageFiles: readonly RepoPath[];
  readonly rules: ReadonlyMap<CheckAddressText, string>;
};

export type ProjectionMeasurement<Report> = {
  readonly report: Report;
  readonly unappliedSlices: readonly RepoPath[];
};

export type MeasureVersionOneProjection = (request: {
  readonly run: NamedEngineRunRequest;
  readonly projection: CheckedVersionOneProjection;
}) => Promise<Result<ProjectionMeasurement<NamedEngineRun>, NamedEngineFailure>>;
