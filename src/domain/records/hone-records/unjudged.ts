export type UnjudgedCause =
  | "base-not-measured"
  | "base-entry-unmapped"
  | "file-not-measured"
  | "check-not-run";

export type Unjudged = { readonly judgement: "unjudged"; readonly cause: UnjudgedCause };
