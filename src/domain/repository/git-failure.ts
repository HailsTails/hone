import type { GitFault } from "./git-fault.ts";

export type GitFailure = {
  readonly kind: "git-failed";
  readonly command: string;
  readonly fault: GitFault;
};
