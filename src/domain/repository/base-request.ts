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

export type RequestedBase =
  | { readonly kind: "given"; readonly base: BaseRequest }
  | { readonly kind: "configured"; readonly fallback: BaseRequest };

export const NO_BASE_REQUESTED: RequestedBase = { kind: "given", base: { kind: "none" } };

export const createEffectiveBaseRequest = (request: {
  readonly requested: RequestedBase;
  readonly configuredTarget: string | undefined;
}): BaseRequest => {
  const { requested, configuredTarget } = request;
  switch (requested.kind) {
    case "given":
      return requested.base;
    case "configured":
      return configuredTarget === undefined
        ? requested.fallback
        : { kind: "target", target: configuredTarget };
  }
};
