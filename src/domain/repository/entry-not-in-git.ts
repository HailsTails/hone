import type { RepoPath } from "./repo-path-types.ts";

export type EntryNotInGit =
  | { readonly kind: "file"; readonly path: RepoPath }
  | { readonly kind: "unheld"; readonly name: string };
