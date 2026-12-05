export type BranchPointRefusal =
  | { readonly kind: "default-branch-unreadable"; readonly remote: string }
  | { readonly kind: "default-branch-without-merge-base"; readonly remote: string }
  | {
      readonly kind: "default-branch-git-failed";
      readonly remote: string;
      readonly gitMessage: string;
    };
