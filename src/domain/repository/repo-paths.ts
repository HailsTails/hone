import type { Result } from "../result.ts";
import type { RepoPath } from "./repo-path-types.ts";
import { isRepoPath } from "./repo-path.ts";

export type RepoPaths<Name extends string> = Readonly<Record<Name, RepoPath>>;

export const areRepoPaths = <Name extends string>(
  paths: Readonly<Record<Name, string>>,
): paths is RepoPaths<Name> => Object.values<string>(paths).every(isRepoPath);

export const createRepoPaths = <Name extends string>(
  paths: Readonly<Record<Name, string>>,
): Result<RepoPaths<Name>, readonly string[]> =>
  areRepoPaths(paths)
    ? { outcome: "ok", value: paths }
    : {
        outcome: "failed",
        error: Object.values<string>(paths).filter((path) => !isRepoPath(path)),
      };
