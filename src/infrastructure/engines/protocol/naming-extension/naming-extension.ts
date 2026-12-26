import { z } from "zod";

import { NAMING_PATTERN_SELECTORS } from "../plugin-settings/typescript-eslint-options.ts";
import {
  DECLARED_NAME_FORMATS,
  DECLARED_NAME_KINDS,
  DECLARING_NODE_TYPES,
  mapNodeToDeclaredNames,
  type DeclaredName,
  type DeclaredNameKind,
} from "./declared-names.ts";

export type NodeListener = (node: unknown) => void;

export type NodeListeners = Readonly<Record<string, NodeListener>>;

const namingContextSchema = z.object({
  options: z.array(z.unknown()),
  report: z.function({ input: [z.unknown()], output: z.unknown() }),
});

const selectorSchema = z.union([z.string(), z.array(z.string())]);

const patternOptionSchema = z.object({
  selector: selectorSchema,
  modifiers: z.array(z.string()).optional(),
  custom: z.object({ regex: z.string(), match: z.literal(true) }),
});

type PatternOption = z.output<typeof patternOptionSchema>;

const readKindPattern = (request: {
  readonly options: readonly PatternOption[];
  readonly kind: DeclaredNameKind;
}): RegExp | undefined => {
  const wanted = NAMING_PATTERN_SELECTORS.find(
    ({ pattern }) => pattern === DECLARED_NAME_FORMATS[request.kind].pattern,
  );
  if (wanted === undefined) return undefined;
  const option = request.options.find(
    (candidate) =>
      JSON.stringify(candidate.selector) === JSON.stringify(wanted.selector) &&
      JSON.stringify(candidate.modifiers ?? []) === JSON.stringify(wanted.modifiers ?? []),
  );
  return option === undefined ? undefined : new RegExp(option.custom.regex, "u");
};

const readPatternOptions = (options: readonly unknown[]): readonly PatternOption[] =>
  options.flatMap((option) => {
    const parsed = patternOptionSchema.safeParse(option);
    return parsed.success ? [parsed.data] : [];
  });

const createDeclaredNameReport = (request: {
  readonly declared: DeclaredName;
  readonly pattern: RegExp;
}) => ({
  node: request.declared.node,
  messageId: "satisfyCustom",
  data: {
    type: DECLARED_NAME_FORMATS[request.declared.kind].label,
    name: request.declared.name,
    regexMatch: "match",
    regex: request.pattern.toString(),
  },
});

export const createNamingExtension = (request: { readonly context: unknown }): NodeListeners => {
  const context = namingContextSchema.safeParse(request.context);
  if (!context.success) return {};
  const { report } = context.data;
  const options = readPatternOptions(context.data.options);
  const patterns = new Map(
    DECLARED_NAME_KINDS.map((kind) => [kind, readKindPattern({ options, kind })]),
  );
  const checkName = (declared: DeclaredName): void => {
    const pattern = patterns.get(declared.kind);
    if (pattern === undefined || pattern.test(declared.name)) return;
    report(createDeclaredNameReport({ declared, pattern }));
  };
  return Object.fromEntries(
    DECLARING_NODE_TYPES.map((nodeType) => [
      nodeType,
      (node: unknown) => mapNodeToDeclaredNames({ nodeType, node }).forEach(checkName),
    ]),
  );
};

const callListener = (request: { readonly listener: unknown; readonly node: unknown }): void => {
  if (typeof request.listener === "function")
    Reflect.apply(request.listener, undefined, [request.node]);
};

export const mergeNodeListeners = <Upstream extends Readonly<Record<string, unknown>>>(request: {
  readonly upstream: Upstream;
  readonly extension: NodeListeners;
}): Upstream & NodeListeners => {
  const { upstream } = request;
  const merged: NodeListeners = Object.fromEntries(
    Object.entries(request.extension).map(([nodeType, listener]) => [
      nodeType,
      Object.hasOwn(upstream, nodeType)
        ? (node: unknown) => {
            callListener({ listener: upstream[nodeType], node });
            listener(node);
          }
        : listener,
    ]),
  );
  return { ...upstream, ...merged };
};

export const createExtendedNamingCreate =
  <Context, Upstream extends Readonly<Record<string, unknown>>>(request: {
    readonly create: (context: Context) => Upstream;
  }) =>
  (context: Context): Upstream & NodeListeners =>
    mergeNodeListeners({
      upstream: request.create(context),
      extension: createNamingExtension({ context }),
    });

type NamingRuleName = "naming-convention";

const NAMING_RULE: NamingRuleName = "naming-convention";

const namingRuleSchema = z.looseObject({
  create: z.function({ input: [z.unknown()], output: z.record(z.string(), z.unknown()) }),
});

export type NamingRule = Readonly<Record<string, unknown>> & {
  create(context: unknown): Readonly<Record<string, unknown>>;
};

export type ExtendedNamingRules = Readonly<Partial<Record<NamingRuleName, NamingRule>>>;

export const createExtendedNamingRule = <
  Context,
  Upstream extends Readonly<Record<string, unknown>>,
>(request: {
  readonly rule: { readonly create: (context: Context) => Upstream };
}): NamingRule => ({
  ...request.rule,
  create: createExtendedNamingCreate({ create: request.rule.create }),
});

export const createExtendedNamingRules = (request: {
  readonly rules: Readonly<Record<string, object>>;
}): ExtendedNamingRules => {
  const rule = namingRuleSchema.safeParse(request.rules[NAMING_RULE]);
  return rule.success ? { [NAMING_RULE]: createExtendedNamingRule({ rule: rule.data }) } : {};
};
