import { z } from "zod";

type Position = { readonly line: number; readonly column: number };

export type SourceLocation = { readonly start: Position; readonly end: Position };

export type SiteNode = Readonly<Record<string, unknown>> & {
  readonly type: string;
  readonly loc?: SourceLocation | null;
  readonly range?: readonly [number, number];
};

type SourceToken = {
  readonly type: string;
  readonly value: string;
  readonly range: readonly [number, number];
  readonly loc: SourceLocation;
};

export type SourceCode = {
  readonly text: string;
  readonly visitorKeys: Readonly<Record<string, readonly string[]>>;
  readonly getFirstToken: (node: SiteNode) => SourceToken | null;
  readonly getTokenBefore: (node: SiteNode | SourceToken) => SourceToken | null;
  readonly getTokenAfter: (node: SiteNode) => SourceToken | null;
  readonly getTokens: (node: SiteNode) => readonly SourceToken[];
  readonly getNodeByRangeIndex: (index: number) => SiteNode | null;
};

export type RuleContext = {
  readonly filename: string;
  readonly options: readonly unknown[];
  readonly sourceCode: SourceCode;
  readonly report: (
    finding: {
      readonly node?: SiteNode;
      readonly loc?: Position | SourceLocation;
      readonly data?: Readonly<Record<string, string>>;
    } & ({ readonly messageId: string } | { readonly message: string }),
  ) => void;
};

export type RuleMeta = {
  readonly type: "problem" | "suggestion";
  readonly docs: { readonly description: string };
  readonly schema: readonly unknown[];
  readonly messages: Readonly<Record<string, string>>;
};

export type FileSite = SiteNode;

type FunctionSiteTypes = readonly [
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
];

export type FunctionSiteType = FunctionSiteTypes[number];

export const FUNCTION_SITE_TYPES: FunctionSiteTypes = [
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
];

export type FunctionSite = SiteNode & {
  readonly type: FunctionSiteType;
  readonly body: SiteNode;
};

export type ClassSite = SiteNode & {
  readonly type: "ClassDeclaration" | "ClassExpression";
};

export type CallSite = SiteNode & { readonly callee: SiteNode };

export type ThrowSite = SiteNode & { readonly argument: SiteNode };

export type IfSite = SiteNode & {
  readonly consequent: SiteNode;
  readonly alternate?: SiteNode | null;
};

export type VariableDeclarationSite = SiteNode & {
  readonly kind: string;
  readonly declarations: readonly { readonly init?: unknown; readonly id: SiteNode }[];
};

const positionSchema = z.object({ line: z.number(), column: z.number() });

const syntaxNodeSchema = z.object({
  type: z.string(),
  loc: z.object({ start: positionSchema, end: positionSchema }).nullish(),
  range: z.tuple([z.number(), z.number()]).optional(),
});

export const isSiteNode = (candidate: unknown): candidate is SiteNode =>
  syntaxNodeSchema.safeParse(candidate).success;

export const readNode = (candidate: unknown): SiteNode | undefined =>
  isSiteNode(candidate) ? candidate : undefined;

export const readNodes = (candidate: unknown): readonly SiteNode[] =>
  Array.isArray(candidate) ? candidate.filter(isSiteNode) : [];

export type SiteObservers = {
  readonly file?: (site: FileSite) => void;
  readonly functions?: (site: FunctionSite) => void;
  readonly classes?: (site: ClassSite) => void;
  readonly calls?: (site: CallSite) => void;
  readonly throws?: (site: ThrowSite) => void;
  readonly ifs?: (site: IfSite) => void;
  readonly variableDeclarations?: (site: VariableDeclarationSite) => void;
};

export type SiteRuleDefinition = {
  readonly meta: RuleMeta;
  readonly observe: (context: RuleContext) => SiteObservers;
};

const createSiteListener = (observers: SiteObservers) =>
  Object.fromEntries(
    (
      [
        ["Program", observers.file],
        ...FUNCTION_SITE_TYPES.map((type) => [type, observers.functions] as const),
        ["ClassDeclaration", observers.classes],
        ["ClassExpression", observers.classes],
        ["CallExpression", observers.calls],
        ["ThrowStatement", observers.throws],
        ["IfStatement", observers.ifs],
        ["VariableDeclaration", observers.variableDeclarations],
      ] as const
    ).filter(([, listen]) => listen !== undefined),
  );

export const isFunctionSite = (node: SiteNode): node is FunctionSite => {
  return FUNCTION_SITE_TYPES.some((type) => type === node.type) && isSiteNode(node["body"]);
};

export const siteRule = (definition: SiteRuleDefinition) => ({
  meta: definition.meta,
  create: (context: RuleContext) => createSiteListener(definition.observe(context)),
});
