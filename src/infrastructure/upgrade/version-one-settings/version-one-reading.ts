import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { ExceptionRepository } from "../../../application/ports/upgrade/exception-repository.ts";
import type { SelectionRepository } from "../../../application/ports/upgrade/selection-repository.ts";
import type {
  RecordsOnDisk,
  VersionOneRead,
  VersionOneReadFailure,
} from "../../../application/ports/upgrade/version-one-read.ts";
import { UNMEASURED_EXCEPTION_BASELINE } from "../../../domain/records/upgrade/discipline-exceptions/exception-baseline.ts";
import type { UpgradeLoadFailure } from "../../../domain/report/upgrade/version-one-load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsolutePath } from "../../../domain/repository/create-absolute-path.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import {
  VERSION_ONE_EXCEPTIONS_FILE_NAME,
  VERSION_ONE_EXCEPTIONS_FOLDER_NAME,
  VERSION_ONE_PROJECTION_FILE_NAME,
  VERSION_ONE_SETTINGS_FILE_NAME,
} from "../../../domain/settings/settings-file.ts";
import { repoPathSchema } from "../../hone-records-folder/repo-path.ts";
import { headRecordsOf } from "../discipline-exceptions-folder/head-records.ts";
import { readVersionOneSettingsText } from "./selection-reader.ts";

export type VersionOneReadRequest = {
  readonly repoRoot: AbsolutePath;
  readonly versionOneSettingsFile: RepoPath;
  readonly fileText: FileTextPort;
  readonly selectionRepository: SelectionRepository;
  readonly exceptionRepository: Pick<ExceptionRepository, "read">;
  readonly recordsOnDisk: RecordsOnDisk;
};

export const readVersionOne = (
  request: VersionOneReadRequest,
): Result<VersionOneRead, VersionOneReadFailure> => {
  const unreadable = (failure: UpgradeLoadFailure): Result<never, VersionOneReadFailure> => ({
    outcome: "failed",
    error: { kind: "version-one-unreadable", failure },
  });
  const file = readVersionOneSettingsText({
    fileText: request.fileText,
    path: createAbsolutePath({ root: request.repoRoot, file: request.versionOneSettingsFile }),
  });
  if (file.outcome === "failed") {
    return unreadable(file.error);
  }
  const selected = request.selectionRepository.read();
  if (selected.outcome === "failed") {
    return unreadable(selected.error);
  }
  const entries = request.exceptionRepository.read();
  if (entries.outcome === "failed") {
    return unreadable(entries.error);
  }
  const heads = headRecordsOf({
    entries: entries.value,
    selection: selected.value.selection,
    fileExceptionWhyChains: selected.value.fileExceptionWhyChains,
    baseline: UNMEASURED_EXCEPTION_BASELINE,
  });
  if (heads.outcome === "failed") {
    return { outcome: "failed", error: { kind: "records-refused", refusal: heads.error } };
  }
  return {
    outcome: "ok",
    value: {
      reading: {
        selection: file.value.file,
        stated: file.value.stated,
        layoutText: file.value.text,
        heads: heads.value,
      },
      versionOneFiles: {
        recordsFiles: request.recordsOnDisk.files,
        recordsFolders: request.recordsOnDisk.folders,
        recordsRoot: request.recordsOnDisk.root,
        settings: request.versionOneSettingsFile,
      },
    },
  };
};

export const VERSION_ONE_FILES = {
  versionOneSettingsFile: repoPathSchema.parse(VERSION_ONE_SETTINGS_FILE_NAME),
  versionOneProjectionFile: repoPathSchema.parse(VERSION_ONE_PROJECTION_FILE_NAME),
  exceptionsFile: repoPathSchema.parse(VERSION_ONE_EXCEPTIONS_FILE_NAME),
  exceptionsFolder: repoPathSchema.parse(VERSION_ONE_EXCEPTIONS_FOLDER_NAME),
};
