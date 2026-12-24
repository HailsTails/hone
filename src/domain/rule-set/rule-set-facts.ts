import type { RuleSetIdentity, TeamRuleSet, ToolRuleSet } from "./clause-address-types.ts";
import type { RuleSetName } from "./identifier-types.ts";
import { isRuleSetName } from "./identifiers.ts";
import { TOOL_IDENTITY } from "./tool-identity.ts";

export type RuleSetSeparator = "/";

export const RULE_SET_SEPARATOR: RuleSetSeparator = "/";

const RESERVED_RULE_SET_NAME: ToolRuleSet = TOOL_IDENTITY.ownRuleSet;

export const RULE_SET_SUFFIX_SEPARATOR = "-";

type ToolRuleSetFacts = {
  readonly ruleSet: ToolRuleSet;
  readonly owner: ToolRuleSet;
  readonly namePrefix: "";
  readonly recordsSegments: readonly [];
  readonly filesRoot: "install-root";
  readonly sharedRecordKinds: "gives";
  readonly checks: "built-in";
  readonly read: "always";
};

type TeamRuleSetFacts = {
  readonly ruleSet: TeamRuleSet;
  readonly owner: RuleSetName;
  readonly namePrefix: `${RuleSetName}${RuleSetSeparator}`;
  readonly recordsSegments: readonly [RuleSetName];
  readonly filesRoot: "declared-location";
  readonly sharedRecordKinds: "receives";
  readonly checks: "pieces";
  readonly read: "with-its-checks";
};

export type RuleSetFacts = ToolRuleSetFacts | TeamRuleSetFacts;

const TOOL_RULE_SET_FACTS: ToolRuleSetFacts = {
  ruleSet: TOOL_IDENTITY.ownRuleSet,
  owner: TOOL_IDENTITY.ownRuleSet,
  namePrefix: "",
  recordsSegments: [],
  filesRoot: "install-root",
  sharedRecordKinds: "gives",
  checks: "built-in",
  read: "always",
};

export const createRuleSetFacts = (request: { readonly ruleSet: RuleSetIdentity }): RuleSetFacts =>
  request.ruleSet === TOOL_RULE_SET_FACTS.ruleSet
    ? TOOL_RULE_SET_FACTS
    : {
        ruleSet: request.ruleSet,
        owner: request.ruleSet.name,
        namePrefix: `${request.ruleSet.name}${RULE_SET_SEPARATOR}`,
        recordsSegments: [request.ruleSet.name],
        filesRoot: "declared-location",
        sharedRecordKinds: "receives",
        checks: "pieces",
        read: "with-its-checks",
      };

export const mapRecordsSegmentsToRuleSet = (request: {
  readonly segments: readonly string[];
}): RuleSetIdentity | undefined => {
  const [name, ...rest] = request.segments;
  if (name === undefined) {
    return TOOL_RULE_SET_FACTS.ruleSet;
  }
  return rest.length === 0 ? createTeamRuleSet({ name }) : undefined;
};

export const createTeamRuleSet = (request: { readonly name: string }): TeamRuleSet | undefined =>
  isRuleSetName(request.name) &&
  request.name !== RESERVED_RULE_SET_NAME &&
  !request.name.startsWith(`${RESERVED_RULE_SET_NAME}${RULE_SET_SUFFIX_SEPARATOR}`)
    ? { name: request.name }
    : undefined;

export const mapOwnerToRuleSet = (request: {
  readonly owner: string;
}): RuleSetIdentity | undefined =>
  request.owner === RESERVED_RULE_SET_NAME
    ? TOOL_RULE_SET_FACTS.ruleSet
    : createTeamRuleSet({ name: request.owner });

export const compareRuleSets = (request: {
  readonly left: RuleSetIdentity;
  readonly right: RuleSetIdentity;
}): "same" | "different" =>
  createRuleSetFacts({ ruleSet: request.left }).owner ===
  createRuleSetFacts({ ruleSet: request.right }).owner
    ? "same"
    : "different";
