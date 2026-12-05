export type TargetRefusal =
  | { readonly kind: "target-unreadable"; readonly target: string }
  | { readonly kind: "target-without-merge-base"; readonly target: string }
  | { readonly kind: "default-branch-unreadable"; readonly remote: string }
  | { readonly kind: "default-branch-without-merge-base"; readonly remote: string };
