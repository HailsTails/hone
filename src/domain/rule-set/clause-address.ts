import type { ClauseAddress } from "./clause-address-types.ts";
import { isClauseId, isDisciplineId } from "./identifiers.ts";
import { createRuleSetFacts, mapOwnerToRuleSet } from "./rule-set-facts.ts";
import { TOOL_IDENTITY } from "./tool-identity.ts";

export const TOOL_RULE_SET = TOOL_IDENTITY.ownRuleSet;

export type ClauseAddressParts = {
  readonly ruleSet: typeof TOOL_RULE_SET | { readonly name: string };
  readonly discipline: string;
  readonly clause: string;
};

type ClauseAddressMatch = {
  readonly owner: string | undefined;
  readonly discipline: string;
  readonly clause: string;
};

const CLAUSE_ADDRESS_TEXT = /^(?:(?<ruleSet>[^/#]+)\/)?(?<discipline>[^/#]+)#(?<clause>[^/#]+)$/;

const matchClauseAddress = (request: { readonly text: string }): ClauseAddressMatch | undefined => {
  const parts = CLAUSE_ADDRESS_TEXT.exec(request.text)?.groups;
  const discipline = parts?.discipline;
  const clause = parts?.clause;
  return discipline === undefined || clause === undefined
    ? undefined
    : { owner: parts?.ruleSet, discipline, clause };
};

export const clauseAddressPartsOf = (request: {
  readonly text: string;
}): ClauseAddressParts | "not-a-clause-address" => {
  const match = matchClauseAddress(request);
  if (match === undefined) {
    return "not-a-clause-address";
  }
  const { owner } = match;
  return {
    ruleSet:
      owner === undefined ? TOOL_RULE_SET : (mapOwnerToRuleSet({ owner }) ?? { name: owner }),
    discipline: match.discipline,
    clause: match.clause,
  };
};

export const clauseAddressOf = (request: {
  readonly text: string;
}): ClauseAddress | "not-a-clause-address" => {
  const match = matchClauseAddress(request);
  if (match === undefined) {
    return "not-a-clause-address";
  }
  const { owner, discipline, clause } = match;
  const ruleSet = owner === undefined ? TOOL_RULE_SET : mapOwnerToRuleSet({ owner });
  return ruleSet !== undefined && isDisciplineId(discipline) && isClauseId(clause)
    ? { ruleSet, discipline, clause }
    : "not-a-clause-address";
};

export const clauseAddressText = (request: { readonly address: ClauseAddress }): string =>
  `${createRuleSetFacts({ ruleSet: request.address.ruleSet }).namePrefix}${request.address.discipline}#${request.address.clause}`;

export const sameClauseAddress = (request: {
  readonly left: ClauseAddress;
  readonly right: ClauseAddress;
}): "same" | "different" =>
  clauseAddressText({ address: request.left }) === clauseAddressText({ address: request.right })
    ? "same"
    : "different";
