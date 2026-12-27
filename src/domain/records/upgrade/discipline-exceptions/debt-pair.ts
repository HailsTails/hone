import type { RepoPath } from "../../../repository/repo-path-types.ts";
import type { ClauseAddress } from "../../../rule-set/upgrade/clause-address-types.ts";
import {
  type ClauseIndex,
  createGroupedClauseIndex,
  readClauseEntry,
} from "../../../rule-set/upgrade/clause-address.ts";

export type DebtPair = {
  readonly clause: ClauseAddress;
  readonly file: RepoPath;
};

export type DebtPairs = ClauseIndex<readonly DebtPair[]>;

export const createDebtPairs = (request: { readonly pairs: readonly DebtPair[] }): DebtPairs =>
  createGroupedClauseIndex({ members: request.pairs });

export const readDebtPair = (request: {
  readonly pairs: DebtPairs;
  readonly pair: DebtPair;
}): DebtPair | undefined =>
  readClauseEntry({ index: request.pairs, clause: request.pair.clause })?.find(
    (held) => held.file === request.pair.file,
  );
