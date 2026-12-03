import type { ClauseAddress } from "../rule-set/clause-address-types.ts";
import { clauseAddressText } from "../rule-set/clause-address.ts";
import { checkAddressOf } from "./check-address.ts";
import type { Check, CheckContent } from "./symptom-catalogue.ts";

export type ClauseChecks<Each extends CheckContent = Check> = ReadonlyMap<string, readonly Each[]>;

export const createClauseChecks = <Each extends CheckContent>(request: {
  readonly catalogues: readonly { readonly checks: readonly Each[] }[];
}): ClauseChecks<Each> =>
  new Map(
    [
      ...Map.groupBy(
        request.catalogues.flatMap(({ checks }) =>
          checks.flatMap((check) =>
            check.clause === undefined
              ? []
              : [{ check, address: clauseAddressText({ address: check.clause }) }],
          ),
        ),
        ({ address }) => address,
      ),
    ].map(([address, held]) => [address, held.map(({ check }) => check)]),
  );

export const mapClauseToChecks = <Each extends CheckContent>(request: {
  readonly clauseChecks: ClauseChecks<Each>;
  readonly clause: ClauseAddress;
}): readonly Each[] =>
  request.clauseChecks.get(clauseAddressText({ address: request.clause })) ?? [];

export type NamedCheck =
  | { readonly named: "unnamed" }
  | { readonly named: "check"; readonly check: Check }
  | { readonly named: "not-of-the-clause"; readonly address: string };

export const checkNamedAt = (request: {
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
