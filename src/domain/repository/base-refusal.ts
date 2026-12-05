import type { BranchPointRefusal } from "./branch-point-refusal.ts";
import type { Commit } from "./commit-types.ts";

export type LandingOutsideHistory = {
  readonly kind: "landing-outside-history";
  readonly revision: Commit;
};

export type BaseRequired = { readonly kind: "base-required" };

export type RevisionWithoutMergeBase = {
  readonly kind: "revision-without-merge-base";
  readonly revision: string;
};

export type BaseRefusal =
  | BranchPointRefusal
  | LandingOutsideHistory
  | BaseRequired
  | RevisionWithoutMergeBase;
