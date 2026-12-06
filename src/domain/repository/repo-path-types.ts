import type { Branded } from "./branded.ts";
import type { WrittenRepoPath } from "./written-repo-path.ts";

export type RepoPath = Branded<string, "RepoPath"> | WrittenRepoPath;
