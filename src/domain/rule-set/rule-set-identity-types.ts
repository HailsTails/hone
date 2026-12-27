import type { RuleSetName } from "./identifier-types.ts";

export type ToolRuleSet = "hone";

export type RuleSetIdentity = ToolRuleSet | { readonly name: RuleSetName };

export type TeamRuleSet = Exclude<RuleSetIdentity, ToolRuleSet>;
