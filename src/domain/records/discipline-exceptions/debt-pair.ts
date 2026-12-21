import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { ClauseAddress } from "../../rule-set/clause-address-types.ts";
import {
  type ClauseIndex,
  clauseAddressOf,
  createGroupedClauseIndex,
  readClauseEntry,
} from "../../rule-set/clause-address.ts";
import type { StructuralExceptionEntry } from "./exception-entry.ts";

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

export const readEntryDebtPair = (request: {
  readonly pairs: DebtPairs;
  readonly entry: StructuralExceptionEntry;
}): DebtPair | undefined => {
  const { entry } = request;
  if (entry.kind === "clause-wide-carve-out") {
    return undefined;
  }
  const clause = clauseAddressOf({ text: entry.clause });
  return clause === "not-a-clause-address"
    ? undefined
    : readClauseEntry({ index: request.pairs, clause })?.find((held) => held.file === entry.file);
};
