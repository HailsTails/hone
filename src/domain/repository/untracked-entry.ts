import type { RepoPath } from "./repo-path-types.ts";
import { isRepoPath } from "./repo-path.ts";

export type UntrackedEntry =
  | { readonly kind: "file"; readonly path: RepoPath }
  | { readonly kind: "no-repo-path"; readonly name: string };

export const createUntrackedEntry = (name: string): UntrackedEntry =>
  isRepoPath(name) ? { kind: "file", path: name } : { kind: "no-repo-path", name };
