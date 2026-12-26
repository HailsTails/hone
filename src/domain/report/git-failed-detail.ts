import type { GitFailure } from "../repository/git-failure.ts";
import type { PushRefusal } from "../repository/push-refusal.ts";
import type { UnheldTrackedName } from "./unheld-tracked-name.ts";

export type GitFailedDetail = GitFailure | PushRefusal | UnheldTrackedName;
