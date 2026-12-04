import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { PrunedDebt } from "./pruned-debt.ts";

export type PruneOutcome = {
  readonly debts: PrunedDebt;
  readonly excludes: readonly RepoPath[];
};
