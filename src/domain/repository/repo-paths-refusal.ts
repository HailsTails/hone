import { NOT_A_REPO_PATH } from "./repo-path.ts";

export const createRepoPathsRefusalDetail = (request: {
  readonly invalidPaths: readonly string[];
}): string => `${request.invalidPaths.join(", ")}: ${NOT_A_REPO_PATH}`;
