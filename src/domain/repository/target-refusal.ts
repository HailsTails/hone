export type TargetRefusal =
  | { readonly kind: "target-unreadable"; readonly target: string }
  | { readonly kind: "target-without-merge-base"; readonly target: string };
