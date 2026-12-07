import type { BranchPointRefusal } from "./branch-point-refusal.ts";

export type RevisionOutsideHistory = {
  readonly kind: "base-revision-outside-history";
  readonly revision: string;
};

export type ResolutionRefusal = BranchPointRefusal | RevisionOutsideHistory;

export type BaseRequired = { readonly kind: "base-required" };

export type RevisionWithoutMergeBase = {
  readonly kind: "revision-without-merge-base";
  readonly revision: string;
};

export type BaseRefusal = ResolutionRefusal | BaseRequired | RevisionWithoutMergeBase;
