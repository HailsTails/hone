import { isRepoPath, NOT_A_REPO_PATH } from "./repo-path.ts";

export const createRepoPathsRefusalDetail = (request: {
  readonly texts: Readonly<Record<string, string>>;
}): string =>
  `${Object.values(request.texts)
    .filter((text) => !isRepoPath(text))
    .join(", ")}: ${NOT_A_REPO_PATH}`;
