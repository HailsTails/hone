export type UnjudgedCause = "base-not-measured" | "base-entry-unmapped" | "file-not-measured";

export type Unjudged = { readonly judgement: "unjudged"; readonly cause: UnjudgedCause };
