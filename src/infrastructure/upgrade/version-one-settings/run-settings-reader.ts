import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { SelectionFileFailure } from "../../../domain/report/upgrade/version-one-read-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsolutePath } from "../../../domain/repository/create-absolute-path.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { UnpinnedForfeitureAssessment } from "../../../domain/settings/assessment.ts";
import type { ReportOutput } from "../../../domain/settings/report-output.ts";
import type { RunSettings } from "../../../domain/settings/run-settings.ts";
import { runSettingsOf } from "./selection-file.ts";
import { readSelectionFile } from "./selection-reader.ts";

export const readRunSettings = (request: {
  readonly fileText: FileTextPort;
  readonly repoRoot: AbsolutePath;
  readonly selectionFile: RepoPath;
}): Result<RunSettings<ReportOutput, UnpinnedForfeitureAssessment>, SelectionFileFailure> => {
  const file = readSelectionFile({
    fileText: request.fileText,
    path: createAbsolutePath({ root: request.repoRoot, file: request.selectionFile }),
  });
  return file.outcome === "failed"
    ? file
    : { outcome: "ok", value: runSettingsOf({ file: file.value }) };
};
