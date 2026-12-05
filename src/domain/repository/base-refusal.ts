import type { Commit } from "./commit-types.ts";
import type { TargetRefusal } from "./target-refusal.ts";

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
  | TargetRefusal
  | LandingOutsideHistory
  | BaseRequired
  | RevisionWithoutMergeBase;
