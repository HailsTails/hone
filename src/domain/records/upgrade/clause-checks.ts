import { mapCheckToAddressText } from "../../language-layer/check-address-text.ts";
import type { Check, CheckAddress } from "../../language-layer/symptom-catalogue.ts";
import type { ClauseAddress } from "../../rule-set/upgrade/clause-address-types.ts";
import { type ClauseIndex, readClauseEntry } from "../../rule-set/upgrade/clause-address.ts";

export type ClauseChecks<Each extends CheckAddress = Check> = ClauseIndex<readonly Each[]>;

export const mapClauseToChecks = <Each extends CheckAddress>(request: {
  readonly clauseChecks: ClauseChecks<Each>;
  readonly clause: ClauseAddress;
}): readonly Each[] =>
  readClauseEntry({ index: request.clauseChecks, clause: request.clause }) ?? [];

export type NamedCheck<Each extends CheckAddress> =
  | { readonly named: "unnamed" }
  | { readonly named: "check"; readonly check: Each }
  | { readonly named: "not-of-the-clause"; readonly address: string };

export const mapAddressToNamedCheck = <Each extends CheckAddress>(request: {
  readonly clauseChecks: ClauseChecks<Each>;
  readonly clause: ClauseAddress;
  readonly address: string | undefined;
}): NamedCheck<Each> => {
  const { address } = request;
  if (address === undefined) {
    return { named: "unnamed" };
  }
  const check = mapClauseToChecks(request).find(
    (each) => mapCheckToAddressText({ check: each }) === address,
  );
  return check === undefined ? { named: "not-of-the-clause", address } : { named: "check", check };
};
