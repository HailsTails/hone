import {
  createRuleSetFacts,
  mapOwnerToRuleSet,
  RULE_SET_SEPARATOR,
  type RuleSetFacts,
  TOOL_RULE_SET,
} from "./rule-set-facts.ts";
import type { RuleSetIdentity } from "./rule-set-identity-types.ts";

export type OwnedName = { readonly ruleSet: RuleSetIdentity; readonly name: string };

export const ownedNameText = <Name extends string>(
  request: OwnedName & { readonly name: Name },
): `${RuleSetFacts["namePrefix"]}${Name}` =>
  `${createRuleSetFacts({ ruleSet: request.ruleSet }).namePrefix}${request.name}`;

export const sameOwnedName = (request: {
  readonly left: OwnedName;
  readonly right: OwnedName;
}): "same" | "different" =>
  ownedNameText(request.left) === ownedNameText(request.right) ? "same" : "different";

const isOwnerAndName = (parts: readonly string[]): parts is readonly [string, string] =>
  parts.length === 2;

export const ownedNameOf = (request: {
  readonly text: string;
}): OwnedName | "not-an-owned-name" => {
  const parts = request.text.split(RULE_SET_SEPARATOR);
  if (!isOwnerAndName(parts)) {
    return parts.length === 1
      ? { ruleSet: TOOL_RULE_SET, name: request.text }
      : "not-an-owned-name";
  }
  const [owner, name] = parts;
  const ruleSet = mapOwnerToRuleSet({ owner });
  return ruleSet === undefined || name === "" ? "not-an-owned-name" : { ruleSet, name };
};
