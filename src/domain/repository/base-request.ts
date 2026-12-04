export type TargetRequest = { readonly kind: "target"; readonly target: string };

export type NoBaseRequest = { readonly kind: "none" };

export type BaseRequest =
  | TargetRequest
  | { readonly kind: "commit"; readonly revision: string }
  | NoBaseRequest;

export type RequestedBase = {
  readonly given: BaseRequest | undefined;
  readonly fallback: BaseRequest;
};

export const NO_BASE_REQUESTED: RequestedBase = {
  given: { kind: "none" },
  fallback: { kind: "none" },
};

const createConfiguredTargetRequest = (request: {
  readonly target: string | undefined;
}): TargetRequest | undefined =>
  request.target === undefined ? undefined : { kind: "target", target: request.target };

export const createEffectiveBaseRequest = (request: {
  readonly requested: RequestedBase;
  readonly configuredTarget: string | undefined;
}): BaseRequest =>
  request.requested.given ??
  createConfiguredTargetRequest({ target: request.configuredTarget }) ??
  request.requested.fallback;
