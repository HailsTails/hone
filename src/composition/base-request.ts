import type { BaseRequest } from "../domain/repository/base-request.ts";

export const mapBaseRevisionToBaseRequest = (request: {
  readonly baseRevision: string | undefined;
}): BaseRequest =>
  request.baseRevision === undefined
    ? { kind: "none" }
    : { kind: "commit", revision: request.baseRevision };
