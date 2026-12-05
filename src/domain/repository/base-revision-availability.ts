import type { Commit } from "./commit-types.ts";

export type BaseRevisionAvailability =
  | { readonly state: "not-given" }
  | { readonly state: "git-failed"; readonly revision: string; readonly gitMessage: string }
  | { readonly state: "landing-outside-history"; readonly revision: Commit }
  | { readonly state: "without-merge-base"; readonly revision: string };
