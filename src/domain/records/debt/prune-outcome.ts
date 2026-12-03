import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { PrunableDebt } from "./prunable-debt.ts";

export type PruneOutcome = {
  readonly debts: readonly PrunableDebt[];
  readonly excludes: readonly RepoPath[];
};
