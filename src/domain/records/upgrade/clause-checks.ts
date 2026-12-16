import { checkAddressOf } from "../../language-layer/check-address.ts";
import type { RuleContent } from "../../language-layer/rule-content.ts";
import type {
  Check,
  CheckAddress,
  CheckContent,
  Symptom,
} from "../../language-layer/symptom-catalogue.ts";
import type { ClauseAddress } from "../../rule-set/clause-address-types.ts";
import { clauseAddressText } from "../../rule-set/clause-address.ts";
import type { VersionOneClause } from "./version-one-clauses.ts";

export type ClauseChecks<Each extends CheckAddress = Check> = ReadonlyMap<string, readonly Each[]>;

export const createClauseChecks = <Each extends CheckContent>(request: {
  readonly clauses: readonly VersionOneClause[];
  readonly content: Pick<RuleContent<keyof Symptom, Each>, "check">;
}): ClauseChecks<Each> =>
  new Map(
    request.clauses.map(({ clause, checks }): readonly [string, readonly Each[]] => [
      clauseAddressText({ address: clause }),
      checks.flatMap((address) => {
        const check = request.content.check(address);
        return check.outcome === "ok" ? [check.value] : [];
      }),
    ]),
  );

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
