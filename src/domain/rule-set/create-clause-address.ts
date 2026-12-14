import type { Result } from "../result.ts";
import type { ClauseAddress } from "./clause-address-types.ts";
import { clauseAddressOf } from "./clause-address.ts";
import type { StaticClauseId } from "./clause-id-of.ts";
import type { StaticDisciplineId } from "./discipline-id-of.ts";
import type { StaticRuleSetName } from "./rule-set-name-of.ts";

type StaticDisciplineAndClause<Text extends string> =
  Text extends `${infer Discipline}#${infer Clause}`
    ? [StaticDisciplineId<Discipline>] extends [never]
      ? never
      : [StaticClauseId<Clause>] extends [never]
        ? never
        : Text
    : never;

export type StaticClauseAddress<Text extends string> = string extends Text
  ? never
  : Text extends `${infer Owner}/${infer Rest}`
    ? [StaticRuleSetName<Owner>] extends [never]
      ? never
      : [StaticDisciplineAndClause<Rest>] extends [never]
        ? never
        : Text
    : StaticDisciplineAndClause<Text>;

export type ClauseAddressRefused = { readonly kind: "not-a-clause-address" };

export const createClauseAddress = <Text extends string>(
  text: StaticClauseAddress<Text>,
): Result<ClauseAddress, ClauseAddressRefused> => {
  const address = clauseAddressOf({ text });
  return address === "not-a-clause-address"
    ? { outcome: "failed", error: { kind: address } }
    : { outcome: "ok", value: address };
};
