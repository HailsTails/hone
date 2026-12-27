import { SETTINGS_FILE_NAME } from "../../domain/settings/settings-file.ts";
import { repoPathSchema } from "../hone-records-folder/repo-path.ts";

export const SETTINGS_FILE = repoPathSchema.parse(SETTINGS_FILE_NAME);
