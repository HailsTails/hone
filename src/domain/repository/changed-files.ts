import type { BaseRevisionAvailability } from "./base-revision-availability.ts";
import type { RepoPath } from "./repo-path-types.ts";

export type ChangedFiles =
  | { readonly measured: "yes"; readonly paths: ReadonlySet<RepoPath> }
  | { readonly measured: "no"; readonly base: BaseRevisionAvailability };

export const CHANGED_FILES_WITHOUT_BASE: ChangedFiles = {
  measured: "no",
  base: { state: "not-given" },
};
