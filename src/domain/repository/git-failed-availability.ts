import type { BaseRevisionAvailability } from "./base-revision-availability.ts";
import type { GitFailure } from "./git-failure.ts";

export const mapGitFailureToFirstLine = (request: { readonly failure: GitFailure }): string =>
  request.failure.detail
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.length > 0) ?? "";

export const createGitFailedAvailability = (request: {
  readonly revision: string;
  readonly failure: GitFailure;
}): BaseRevisionAvailability => ({
  state: "git-failed",
  revision: request.revision,
  gitMessage: mapGitFailureToFirstLine({ failure: request.failure }),
});
