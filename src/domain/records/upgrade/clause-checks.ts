import { checkAddressOf, qualifiedCheckAddressOf } from "../../language-layer/check-address.ts";
import type { Check, CheckAddress } from "../../language-layer/symptom-catalogue.ts";
import type { ClauseAddress } from "../../rule-set/clause-address-types.ts";
import { clauseAddressText } from "../../rule-set/clause-address.ts";
import type { VersionOneClause } from "./version-one-clauses.ts";

export type ClauseChecks<Each extends CheckAddress = Check> = ReadonlyMap<string, readonly Each[]>;

export const createClauseChecks = <Each extends CheckAddress>(request: {
  readonly clauses: readonly VersionOneClause[];
  readonly checks: readonly Each[];
}): ClauseChecks<Each> => {
  const held = new Map(request.checks.map((check) => [qualifiedCheckAddressOf({ check }), check]));
  return new Map(
    request.clauses.map(({ clause, checks }): readonly [string, readonly Each[]] => [
      clauseAddressText({ address: clause }),
      checks.flatMap((check) => held.get(qualifiedCheckAddressOf({ check })) ?? []),
    ]),
  );
};

export const mapClauseToChecks = <Each extends CheckAddress>(request: {
  readonly clauseChecks: ClauseChecks<Each>;
  readonly clause: ClauseAddress;
}): readonly Each[] =>
  request.clauseChecks.get(clauseAddressText({ address: request.clause })) ?? [];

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
    (each) => checkAddressOf({ check: each }) === address,
  );
  return check === undefined ? { named: "not-of-the-clause", address } : { named: "check", check };
};
