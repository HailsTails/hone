import type { TeamRuleSetFault } from "../../../domain/rule-set/team-rule-set-fault.ts";

export type MapTeamRuleSetFaultToText = (request: { readonly fault: TeamRuleSetFault }) => string;
