import type {
  SelectionFileFailure,
  SelectionReadFailure,
} from "../../../domain/report/upgrade/version-one-read-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { UnpinnedForfeitureAssessment } from "../../../domain/settings/assessment.ts";
import type { ReportOutput } from "../../../domain/settings/report-output.ts";
import type { RunSettings } from "../../../domain/settings/run-settings.ts";
import type { SelectionReading } from "../../../domain/settings/upgrade/selection/selection.ts";
import type { FileTextPort } from "../file-system/file-text-port.ts";
import type { ModuleExtension } from "../host/module-extension.ts";
import type { PathPort } from "../host/path-port.ts";

export type SelectionRepository = {
  readonly read: () => Result<SelectionReading, SelectionReadFailure>;
};

export type SelectionRepositoryRequest = {
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly moduleExtension: ModuleExtension;
  readonly fileText: FileTextPort;
  readonly path: PathPort;
};

export type SelectionRepositoryOf = (request: SelectionRepositoryRequest) => SelectionRepository;

export type RunSettingsOf = (request: {
  readonly repoRoot: AbsolutePath;
}) => Result<RunSettings<ReportOutput, UnpinnedForfeitureAssessment>, SelectionFileFailure>;
