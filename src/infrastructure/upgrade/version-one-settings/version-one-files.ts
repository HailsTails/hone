import {
  VERSION_ONE_EXCEPTIONS_FILE_NAME,
  VERSION_ONE_EXCEPTIONS_FOLDER_NAME,
  VERSION_ONE_PROJECTION_FILE_NAME,
  VERSION_ONE_SETTINGS_FILE_NAME,
} from "../../../domain/settings/settings-file.ts";
import { repoPathSchema } from "../../hone-records-folder/repo-path.ts";

export const VERSION_ONE_FILES = {
  versionOneSettingsFile: repoPathSchema.parse(VERSION_ONE_SETTINGS_FILE_NAME),
  versionOneProjectionFile: repoPathSchema.parse(VERSION_ONE_PROJECTION_FILE_NAME),
  exceptionsFile: repoPathSchema.parse(VERSION_ONE_EXCEPTIONS_FILE_NAME),
  exceptionsFolder: repoPathSchema.parse(VERSION_ONE_EXCEPTIONS_FOLDER_NAME),
};
