import type { RepoPath } from "./repo-path-types.ts";
import { isRepoPath } from "./repo-path.ts";

export type RepoPaths<Name extends string> = Readonly<Record<Name, RepoPath>>;

export const areRepoPaths = <Name extends string>(
  paths: Readonly<Record<Name, string>>,
): paths is RepoPaths<Name> => Object.values<string>(paths).every(isRepoPath);
