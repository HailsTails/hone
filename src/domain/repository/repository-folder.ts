import type { RepoPath } from "./repo-path-types.ts";
import { isRepoPath } from "./repo-path.ts";

type RepositoryRoot = ".";

export type RepositoryFolder = RepositoryRoot | RepoPath;

const REPOSITORY_ROOT: RepositoryRoot = ".";

export const isRepositoryFolder = (text: string): text is RepositoryFolder =>
  text === REPOSITORY_ROOT || isRepoPath(text);
