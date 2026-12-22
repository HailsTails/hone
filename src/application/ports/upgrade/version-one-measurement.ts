import type { CheckAddressText } from "../../../domain/language-layer/check-address-text.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { SettingsFileName } from "../../../domain/settings/settings-file.ts";
import type { NamedEngineFailure } from "../engine/engine-port.ts";
import type { NamedEngineMeasurement, NamedEngineRunRequest } from "../engine/engine-run.ts";

export type CheckedVersionOneProjection = {
  readonly settingsFile: SettingsFileName;
  readonly projectionFile: RepoPath;
  readonly packageFiles: readonly RepoPath[];
  readonly rules: ReadonlyMap<CheckAddressText, string>;
};

export type MeasureVersionOneProjection = (request: {
  readonly run: NamedEngineRunRequest;
  readonly projection: CheckedVersionOneProjection;
}) => Promise<Result<NamedEngineMeasurement, NamedEngineFailure>>;
