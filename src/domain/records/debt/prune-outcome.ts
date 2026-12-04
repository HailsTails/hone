import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { StaleRecord } from "../answering/answering.ts";
import type { PrunedDebt } from "./pruned-debt.ts";

export type PruneOutcome = {
  readonly debts: PrunedDebt;
  readonly records: readonly StaleRecord[];
  readonly excludes: readonly RepoPath[];
};
