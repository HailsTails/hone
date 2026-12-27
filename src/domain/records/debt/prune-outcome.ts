import type { UnmatchedFixture } from "../../repository/fixture-files.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { UnansweringRecord } from "../answering/answering.ts";
import type { PrunedDebt } from "./pruned-debt.ts";

export type PruneOutcome = {
  readonly debts: PrunedDebt;
  readonly records: readonly UnansweringRecord[];
  readonly excludes: readonly RepoPath[];
  readonly fixtures: readonly UnmatchedFixture[];
};
