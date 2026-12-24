import type { ClauseAddress } from "./clause-address-types.ts";
import { isClauseId, isDisciplineId } from "./identifiers.ts";
import { compareRuleSets, createRuleSetFacts, mapOwnerToRuleSet } from "./rule-set-facts.ts";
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

export const CLAUSE_ADDRESS_FORM = "[<ruleSet>/]<discipline>#<clause>";

const mapTextToClauseAddressMatch = (request: {
  readonly text: string;
}): ClauseAddressMatch | undefined => {
  const parts = CLAUSE_ADDRESS_TEXT.exec(request.text)?.groups;
  const discipline = parts?.["discipline"];
  const clause = parts?.["clause"];
  return discipline === undefined || clause === undefined
    ? undefined
    : { owner: parts?.["ruleSet"], discipline, clause };
};

const mapOwnerToRuleSetPart = (request: {
  readonly owner: string;
}): ClauseAddressParts["ruleSet"] => mapOwnerToRuleSet(request) ?? { name: request.owner };

export const clauseAddressPartsOf = (request: {
  readonly text: string;
}): ClauseAddressParts | "not-a-clause-address" => {
  const match = mapTextToClauseAddressMatch(request);
  if (match === undefined) {
    return "not-a-clause-address";
  }
  const { owner } = match;
  return {
    ruleSet: owner === undefined ? TOOL_RULE_SET : mapOwnerToRuleSetPart({ owner }),
    discipline: match.discipline,
    clause: match.clause,
  };
};

export const clauseAddressOf = (request: {
  readonly text: string;
}): ClauseAddress | "not-a-clause-address" => {
  const match = mapTextToClauseAddressMatch(request);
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

export const compareClauseAddresses = (request: {
  readonly left: ClauseAddress;
  readonly right: ClauseAddress;
}): "same" | "different" =>
  compareRuleSets({ left: request.left.ruleSet, right: request.right.ruleSet }) === "same" &&
  request.left.discipline === request.right.discipline &&
  request.left.clause === request.right.clause
    ? "same"
    : "different";

export type ClauseIndex<Entry> = {
  readonly entries: ReadonlyMap<string, Entry>;
};

const createClauseIndexKey = (request: { readonly clause: ClauseAddress }): string =>
  JSON.stringify([
    createRuleSetFacts({ ruleSet: request.clause.ruleSet }).owner,
    request.clause.discipline,
    request.clause.clause,
  ]);

export const createClauseIndex = <Entry>(request: {
  readonly entries: readonly (readonly [ClauseAddress, Entry])[];
}): ClauseIndex<Entry> => ({
  entries: new Map(
    request.entries.map(([clause, entry]) => [createClauseIndexKey({ clause }), entry]),
  ),
});

export const createMemberClauseIndex = <
  Member extends { readonly clause: ClauseAddress },
>(request: {
  readonly members: readonly Member[];
}): ClauseIndex<Member> =>
  createClauseIndex({
    entries: request.members.map((member): readonly [ClauseAddress, Member] => [
      member.clause,
      member,
    ]),
  });

export const createGroupedClauseIndex = <
  Member extends { readonly clause: ClauseAddress },
>(request: {
  readonly members: readonly Member[];
}): ClauseIndex<readonly Member[]> => ({
  entries: Map.groupBy(request.members, (member) =>
    createClauseIndexKey({ clause: member.clause }),
  ),
});

export const readClauseEntry = <Entry>(request: {
  readonly index: ClauseIndex<Entry>;
  readonly clause: ClauseAddress;
}): Entry | undefined =>
  request.index.entries.get(createClauseIndexKey({ clause: request.clause }));

export const readClauseEntries = <Entry>(request: {
  readonly index: ClauseIndex<Entry>;
}): readonly Entry[] => [...request.index.entries.values()];

type Occurrence<Member> = { readonly member: Member; readonly occurrence: "first" | "repeat" };

const createOccurrences = <Member>(request: {
  readonly members: readonly Member[];
  readonly key: (member: Member) => string;
}): readonly Occurrence<Member>[] => {
  const keyed = request.members.map((member) => ({ member, key: request.key(member) }));
  const keys = keyed.map(({ key }) => key);
  return keyed.map(({ member, key }, index) => ({
    member,
    occurrence: keys.indexOf(key) === index ? "first" : "repeat",
  }));
};

export const findRepeatedClauses = (request: {
  readonly clauses: readonly ClauseAddress[];
}): readonly ClauseAddress[] =>
  createOccurrences({
    members: request.clauses,
    key: (clause) => createClauseIndexKey({ clause }),
  }).flatMap(({ member, occurrence }) => (occurrence === "repeat" ? [member] : []));

const createDisciplineKey = (request: { readonly clause: ClauseAddress }): string =>
  JSON.stringify([
    createRuleSetFacts({ ruleSet: request.clause.ruleSet }).owner,
    request.clause.discipline,
  ]);

export const findFirstOfEachDiscipline = <
  Member extends { readonly clause: ClauseAddress },
>(request: {
  readonly members: readonly Member[];
}): readonly Member[] =>
  createOccurrences({
    members: request.members,
    key: (member) => createDisciplineKey({ clause: member.clause }),
  }).flatMap(({ member, occurrence }) => (occurrence === "first" ? [member] : []));
