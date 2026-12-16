import { mapCheckToAddressText } from "../../language-layer/check-address-text.ts";
import type { RuleContent } from "../../language-layer/rule-content.ts";
import type {
  Check,
  CheckAddress,
  CheckContent,
  Symptom,
} from "../../language-layer/symptom-catalogue.ts";
import type { ClauseAddress } from "../../rule-set/clause-address-types.ts";
import {
  type ClauseIndex,
  createClauseIndex,
  readClauseEntries,
  readClauseEntry,
} from "../../rule-set/clause-address.ts";
import type { VersionOneClause } from "./version-one-clauses.ts";

export type ClauseChecks<Each extends CheckAddress = Check> = ClauseIndex<readonly Each[]>;

export const createClauseChecks = <Each extends CheckContent>(request: {
  readonly versionOneClauses: readonly ClauseIndex<VersionOneClause>[];
  readonly content: Pick<RuleContent<keyof Symptom, Each>, "check">;
}): ClauseChecks<Each> =>
  createClauseIndex({
    entries: request.versionOneClauses
      .flatMap((index) => readClauseEntries({ index }))
      .map(({ clause, checks }): readonly [ClauseAddress, readonly Each[]] => [
        clause,
        checks.flatMap((address) => {
          const check = request.content.check(address);
          return check.outcome === "ok" ? [check.value] : [];
        }),
      ]),
  });

export const mapClauseToChecks = <Each extends CheckAddress>(request: {
  readonly clauseChecks: ClauseChecks<Each>;
  readonly clause: ClauseAddress;
}): readonly Each[] =>
  readClauseEntry({ index: request.clauseChecks, clause: request.clause }) ?? [];

export type NamedCheck =
  | { readonly named: "unnamed" }
  | { readonly named: "check"; readonly check: Check }
  | { readonly named: "not-of-the-clause"; readonly address: string };

export const mapAddressToNamedCheck = (request: {
  readonly clauseChecks: ClauseChecks;
  readonly clause: ClauseAddress;
  readonly address: string | undefined;
}): NamedCheck => {
  const { address } = request;
  if (address === undefined) {
    return { named: "unnamed" };
  }
  const check = mapClauseToChecks(request).find(
    (each) => mapCheckToAddressText({ check: each }) === address,
  );
  return check === undefined ? { named: "not-of-the-clause", address } : { named: "check", check };
};
