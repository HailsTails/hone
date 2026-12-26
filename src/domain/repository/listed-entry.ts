import type { RepoPath } from "./repo-path-types.ts";

export type ListedEntry =
  | { readonly kind: "file"; readonly path: RepoPath }
  | { readonly kind: "unheld"; readonly name: string };

export const mapListedEntriesToPaths = (request: {
  readonly entries: readonly ListedEntry[];
}): readonly RepoPath[] =>
  request.entries.flatMap((entry) => (entry.kind === "file" ? [entry.path] : []));

export const mapListedEntriesToUnheldNames = (request: {
  readonly entries: readonly ListedEntry[];
}): readonly string[] =>
  request.entries.flatMap((entry) => (entry.kind === "unheld" ? [entry.name] : []));
