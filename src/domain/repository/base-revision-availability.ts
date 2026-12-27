import type { GitFailure } from "./git-failure.ts";

export type BaseRevisionAvailability =
  | { readonly state: "not-given" }
  | { readonly state: "git-failed"; readonly revision: string; readonly failure: GitFailure }
  | { readonly state: "without-merge-base"; readonly revision: string };
