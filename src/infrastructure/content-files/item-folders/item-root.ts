import { SYMPTOM_CATALOGUE_SEGMENTS } from "../../../domain/language-layer/symptom-catalogue-location.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsolutePath } from "../../../domain/repository/create-absolute-path.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { repoPathSchema } from "../../hone-records-folder/repo-path.ts";

const ITEM_FOLDER: RepoPath = repoPathSchema.parse(SYMPTOM_CATALOGUE_SEGMENTS.join("/"));

export const createItemRoot = (request: { readonly ruleSetRoot: AbsolutePath }): AbsolutePath =>
  createAbsolutePath({ root: request.ruleSetRoot, file: ITEM_FOLDER });
