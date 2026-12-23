import type { GitFailure } from "../repository/git-failure.ts";
import type { PushRefusal } from "../repository/push-refusal.ts";

export type GitFailedDetail = GitFailure | PushRefusal;
