export type TargetRequest = { readonly kind: "target"; readonly target: string };

export type DefaultBranchRequest = { readonly kind: "default-branch"; readonly remote: string };

export type NoBaseRequest = { readonly kind: "none" };

export type BaseRequest =
  | TargetRequest
  | DefaultBranchRequest
  | { readonly kind: "commit"; readonly revision: string }
  | NoBaseRequest;

export const mapRemoteToDefaultBranch = (request: { readonly remote: string }): string =>
  `refs/remotes/${request.remote}/HEAD`;
