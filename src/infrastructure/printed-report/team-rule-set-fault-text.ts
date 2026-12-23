import type { MapTeamRuleSetFaultToText } from "../../application/ports/report/team-rule-set-fault-text.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { RULE_SET_SUFFIX_SEPARATOR } from "../../domain/rule-set/rule-set-facts.ts";
import type { TeamRuleSetFault } from "../../domain/rule-set/team-rule-set-fault.ts";
import { type FailureFieldsTable, mapFailureToText } from "./load-failures/failure-fields-table.ts";

const TEAM_RULE_SET_FAULT_FIELDS: FailureFieldsTable<TeamRuleSetFault, unknown> = {
  "name-refused": ({ failure }) => [
    `${failure.name} is not a team rule set name: use lower-case letters, digits and hyphens, and neither ${TOOL_RULE_SET} nor a name starting ${TOOL_RULE_SET}${RULE_SET_SUFFIX_SEPARATOR}`,
  ],
  "root-outside-repository": ({ failure }) => [
    `the root ${failure.root} of rule set ${failure.name} is not a path inside the repository`,
  ],
  "root-unresolved": ({ failure }) => [
    `the root ${failure.root} of rule set ${failure.name} does not resolve, because the working directory cannot be used`,
  ],
};

export const mapTeamRuleSetFaultToText: MapTeamRuleSetFaultToText = ({ fault }) =>
  mapFailureToText({ table: TEAM_RULE_SET_FAULT_FIELDS, wording: { failure: fault } });
