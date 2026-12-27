import type { SourceLocation } from "../../../protocol/plugin-rules/rule-sites.ts";

export type RuleVisit = { visit(...nodes: unknown[]): unknown }["visit"];

export type RuleVisitor = Readonly<Record<string, RuleVisit>>;

export type PluginRuleMeta = {
  readonly type: "problem" | "suggestion" | "layout";
  readonly messages?: Readonly<Record<string, string>>;
};

export type GovernedRuleContext = {
  readonly sourceCode: { readonly getAllComments: () => readonly unknown[] };
  readonly report: (finding: {
    readonly loc: SourceLocation;
    readonly messageId: string;
    readonly data: Readonly<Record<string, string>>;
  }) => void;
};

export type PluginRule = {
  readonly meta: PluginRuleMeta;
  readonly create: (context: GovernedRuleContext) => RuleVisitor;
};

export type PluginRules = Readonly<Record<string, PluginRule>>;

export type GovernedPlugin = {
  readonly meta?: { readonly name: string; readonly version: string };
  readonly rules: PluginRules;
};
