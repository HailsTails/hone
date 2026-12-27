import type { GitFailure } from "./git-failure.ts";

export type BranchPointRefusal =
  | { readonly kind: "target-unreadable"; readonly target: string }
  | { readonly kind: "target-without-merge-base"; readonly target: string }
  | { readonly kind: "target-git-failed"; readonly target: string; readonly failure: GitFailure }
  | { readonly kind: "default-branch-unreadable"; readonly remote: string }
  | { readonly kind: "default-branch-without-merge-base"; readonly remote: string }
  | {
      readonly kind: "default-branch-git-failed";
      readonly remote: string;
      readonly failure: GitFailure;
    };
