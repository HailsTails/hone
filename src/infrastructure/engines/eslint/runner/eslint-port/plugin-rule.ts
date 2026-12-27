export type RuleVisit = { visit(...nodes: unknown[]): unknown }["visit"];

export type RuleVisitor = Readonly<Record<string, RuleVisit>>;

export type PluginRuleMeta = {
  readonly type: "problem" | "suggestion" | "layout";
  readonly messages?: Readonly<Record<string, string>>;
};

export type PluginRule = {
  readonly meta: PluginRuleMeta;
  create(context: never): RuleVisitor;
};

export type PluginRules = Readonly<Record<string, PluginRule>>;

export type GovernedPlugin = {
  readonly meta?: { readonly name: string; readonly version: string };
  readonly rules: PluginRules;
};
