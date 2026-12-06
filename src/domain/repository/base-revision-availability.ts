export type BaseRevisionAvailability =
  | { readonly state: "not-given" }
  | { readonly state: "git-failed"; readonly revision: string; readonly gitMessage: string }
  | { readonly state: "without-merge-base"; readonly revision: string };
