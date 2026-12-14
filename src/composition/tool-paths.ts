import { RECORDS_FOLDER } from "../domain/records/hone-records/records-layout.ts";
import { isRepoPath } from "../domain/repository/repo-path.ts";
import type { Result } from "../domain/result.ts";
import { isEveryValue } from "../domain/settings/every-value.ts";
import {
  VERSION_ONE_EXCEPTIONS_FILE_NAME,
  VERSION_ONE_EXCEPTIONS_FOLDER_NAME,
  VERSION_ONE_SETTINGS_FILE_NAME,
} from "../domain/settings/settings-file.ts";
import type { ToolPaths } from "./tool-ports.ts";
import { createWrittenRepoPathsRefused, type WrittenRepoPathRefused } from "./written-repo-path.ts";

const TOOL_PATHS = {
  recordsFolder: RECORDS_FOLDER,
  versionOneSettingsFile: VERSION_ONE_SETTINGS_FILE_NAME,
  exceptionsFile: VERSION_ONE_EXCEPTIONS_FILE_NAME,
  exceptionsFolder: VERSION_ONE_EXCEPTIONS_FOLDER_NAME,
} as const;

export const createToolPaths = (): Result<ToolPaths, WrittenRepoPathRefused> => {
  if (!isEveryValue(TOOL_PATHS, isRepoPath)) {
    return createWrittenRepoPathsRefused({ texts: TOOL_PATHS });
  }
  return { outcome: "ok", value: TOOL_PATHS };
};
