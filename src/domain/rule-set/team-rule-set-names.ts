import { isRuleSetName } from "./identifiers.ts";
import { createTeamRuleSet, RULE_SET_SUFFIX_SEPARATOR } from "./rule-set-facts.ts";

export type RuleSetNameCollision = { readonly name: string; readonly other: string };

export const findReservedRuleSetName = (request: {
  readonly names: readonly string[];
}): string | undefined =>
  request.names.find((name) => isRuleSetName(name) && createTeamRuleSet({ name }) === undefined);

export const findRuleSetNameCollision = (request: {
  readonly names: readonly string[];
}): RuleSetNameCollision | undefined => {
  const [collision] = request.names.flatMap((name) =>
    request.names
      .filter((other) => other.startsWith(`${name}${RULE_SET_SUFFIX_SEPARATOR}`))
      .map((other) => ({ name, other })),
  );
  return collision;
};
