import { RECORDS_FOLDER } from "../../../domain/records/hone-records/records-layout.ts";
import { repoPathSchema } from "../repo-path.ts";

export const RECORDS_FOLDER_PATH = repoPathSchema.parse(RECORDS_FOLDER);
