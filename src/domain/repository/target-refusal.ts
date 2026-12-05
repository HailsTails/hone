export type TargetRefusal =
  | { readonly kind: "target-unreadable"; readonly target: string }
  | { readonly kind: "target-without-merge-base"; readonly target: string };

export type BaseRevisionRefusal = {
  readonly kind: "base-revision-outside-history";
  readonly revision: string;
};

export type BaseRefusal = TargetRefusal | BaseRevisionRefusal;
