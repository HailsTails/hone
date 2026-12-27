import type { BaseRevisionAvailability } from "./base-revision-availability.ts";
import type { GitFailure } from "./git-failure.ts";

export const createGitFailedAvailability = (request: {
  readonly revision: string;
  readonly failure: GitFailure;
}): BaseRevisionAvailability => ({
  state: "git-failed",
  revision: request.revision,
  failure: request.failure,
});
