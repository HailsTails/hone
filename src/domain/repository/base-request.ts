export type TargetRequest = { readonly kind: "target"; readonly target: string };

export type NoBaseRequest = { readonly kind: "none" };

export type BaseRequest =
  | TargetRequest
  | { readonly kind: "commit"; readonly revision: string }
  | NoBaseRequest;
