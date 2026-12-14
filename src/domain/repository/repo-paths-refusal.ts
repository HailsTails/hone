import { listFailingValues } from "../settings/every-value.ts";
import { isRepoPath, NOT_A_REPO_PATH } from "./repo-path.ts";

export const createRepoPathsRefusalDetail = (request: {
  readonly texts: Readonly<Record<string, string>>;
}): string =>
  `${listFailingValues({ texts: request.texts, check: isRepoPath }).join(", ")}: ${NOT_A_REPO_PATH}`;
