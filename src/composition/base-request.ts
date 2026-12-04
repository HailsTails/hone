import type { BaseOptions } from "../application/ports/command/command-arguments.ts";
import type { BaseRequest, RequestedBase } from "../domain/repository/base-request.ts";

const mapBaseOptionsToBaseRequest = (options: BaseOptions): BaseRequest | undefined => {
  if (options.target !== undefined) {
    return { kind: "target", target: options.target };
  }
  return options.baseRevision === undefined
    ? undefined
    : { kind: "commit", revision: options.baseRevision };
};

export const createRequestedBase = (request: {
  readonly options: BaseOptions;
  readonly fallback: BaseRequest;
}): RequestedBase => ({
  given: mapBaseOptionsToBaseRequest(request.options),
  fallback: request.fallback,
});
