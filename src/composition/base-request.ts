import type { BaseOptions } from "../application/ports/command/command-arguments.ts";
import type { BaseRequest, RequestedBase } from "../domain/repository/base-request.ts";

export const createRequestedBase = (request: {
  readonly options: BaseOptions;
  readonly fallback: BaseRequest;
}): RequestedBase => {
  const { options, fallback } = request;
  if (options.target !== undefined) {
    return { kind: "given", base: { kind: "target", target: options.target } };
  }
  return options.baseRevision === undefined
    ? { kind: "configured", fallback }
    : { kind: "given", base: { kind: "commit", revision: options.baseRevision } };
};
