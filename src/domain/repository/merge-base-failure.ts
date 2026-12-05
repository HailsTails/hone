import type { GitFailure } from "./git-failure.ts";

export type MergeBaseFailure = GitFailure | { readonly kind: "no-merge-base" };
