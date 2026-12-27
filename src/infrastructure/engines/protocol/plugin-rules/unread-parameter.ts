import { z } from "zod";

import {
  FUNCTION_SITE_TYPES,
  isSyntaxNode,
  readNode,
  readNodes,
  type RuleContext,
  type RuleMeta,
  type SyntaxNode,
} from "./rule-sites.ts";

type Identifier = SyntaxNode & {
  readonly name: string;
  readonly range: readonly [number, number];
  readonly parent: SyntaxNode;
};

type Reference = {
  readonly access: "read" | "unread";
  readonly use: "type" | "value";
  readonly identifier: Identifier;
};

type ScopedVariable<ScopeReference> = {
  readonly name: string;
  readonly defs: readonly { readonly type: string }[];
  readonly identifiers: readonly Identifier[];
  readonly references: readonly ScopeReference[];
};

type FunctionSite = SyntaxNode & {
  readonly params: readonly (SyntaxNode & { readonly range: readonly [number, number] })[];
  readonly parent: SyntaxNode;
};

type SourceCode<ScopeReference = Reference> = {
  readonly getDeclaredVariables: (site: SyntaxNode) => readonly ScopedVariable<ScopeReference>[];
  readonly getAncestors: (site: SyntaxNode) => readonly SyntaxNode[];
  readonly getScope: (site: FunctionSite) => {
    readonly variables: readonly ScopedVariable<ScopeReference>[];
  };
};

type UnreadRuleContext = Pick<RuleContext, "report"> & {
  readonly sourceCode: SourceCode;
  readonly leading: LeadingParameters;
};

type PluginContext = Pick<RuleContext, "report" | "options"> & {
  readonly sourceCode: SourceCode<unknown>;
};

const LEADING_PARAMETERS = ["callers-may-set", "own-signatures"] as const;

type LeadingParameters = (typeof LEADING_PARAMETERS)[number];

const leadingOptionSchema = z.strictObject({ leading: z.enum(LEADING_PARAMETERS) });

const leadingOptionsSchema = z.tuple([leadingOptionSchema]).or(z.tuple([]));

const referenceSchema = z.object({
  isRead: z.function({ input: [], output: z.boolean() }),
  isValueReference: z.boolean().optional(),
  identifier: z.custom<Identifier>(
    (node) =>
      isSyntaxNode(node) &&
      typeof node["name"] === "string" &&
      node.range !== undefined &&
      isSyntaxNode(node["parent"]),
  ),
});

const mapReference = (candidate: unknown): Reference => {
  const reference = referenceSchema.parse(candidate);
  return {
    access: reference.isRead.call(candidate) ? "read" : "unread",
    use: reference.isValueReference === false ? "type" : "value",
    identifier: reference.identifier,
  };
};

const mapVariable = (variable: ScopedVariable<unknown>): ScopedVariable<Reference> => ({
  ...variable,
  references: variable.references.map(mapReference),
});

const mapOptionsToLeading = (options: readonly unknown[]): LeadingParameters => {
  const [chosen] = leadingOptionsSchema.parse(options);
  return chosen?.leading ?? "callers-may-set";
};

const createRuleContext = (context: PluginContext): UnreadRuleContext => ({
  report: (finding) => context.report(finding),
  leading: mapOptionsToLeading(context.options),
  sourceCode: {
    getDeclaredVariables: (site) => context.sourceCode.getDeclaredVariables(site).map(mapVariable),
    getAncestors: (site) => context.sourceCode.getAncestors(site),
    getScope: (site) => ({
      variables: context.sourceCode.getScope(site).variables.map(mapVariable),
    }),
  },
});

const valueUse = (request: {
  readonly reference: Reference;
  readonly sourceCode: SourceCode;
}): "read" | "unread" => {
  const { reference, sourceCode } = request;
  if (reference.access === "unread" || reference.use === "type") return "unread";
  const { identifier } = reference;
  if (identifier.type !== "Identifier") return "read";
  const { parent } = identifier;
  if (
    (parent.type === "UpdateExpression" ||
      (parent.type === "AssignmentExpression" && parent["left"] === identifier)) &&
    readNode(parent["parent"])?.type === "ExpressionStatement"
  )
    return "unread";
  return sourceCode
    .getAncestors(identifier)
    .some(({ type }) => type === "TSTypeQuery" || type === "TSTypePredicate")
    ? "unread"
    : "read";
};

const bindingReach = (request: {
  readonly identifier: Identifier;
  readonly parameter: FunctionSite["params"][number];
}): "inside" | "outside" => {
  const identifier = request.identifier.range;
  const parameter = request.parameter.range;
  return identifier[0] >= parameter[0] && identifier[1] <= parameter[1] ? "inside" : "outside";
};

const restDisposition = (identifier: Identifier): "excluded" | "included" => {
  const parent = identifier.parent;
  const entry =
    parent.type === "AssignmentPattern" && parent["left"] === identifier ? parent : identifier;
  const containing = readNode(entry["parent"]);
  if (containing?.type === "Property" && containing["value"] === entry) {
    const pattern = readNode(containing["parent"]);
    return pattern?.type === "ObjectPattern" &&
      readNodes(pattern["properties"]).some((property) => property.type === "RestElement")
      ? "excluded"
      : "included";
  }
  return containing?.type === "ArrayPattern" &&
    readNodes(containing["elements"]).some((element) => element.type === "RestElement")
    ? "excluded"
    : "included";
};

const bindingKindOf = (parameter: FunctionSite["params"][number]): "destructured" | "slot" => {
  const binding = parameter.type === "AssignmentPattern" ? readNode(parameter["left"]) : parameter;
  return binding?.type === "ArrayPattern" || binding?.type === "ObjectPattern"
    ? "destructured"
    : "slot";
};

const parameterBindingsOf = (request: {
  readonly site: FunctionSite;
  readonly sourceCode: SourceCode;
}) =>
  request.sourceCode.getDeclaredVariables(request.site).flatMap((variable) => {
    if (!variable.defs.some(({ type }) => type === "Parameter")) return [];
    const [identifier] = variable.identifiers;
    if (
      identifier === undefined ||
      identifier.name === "this" ||
      restDisposition(identifier) === "excluded"
    )
      return [];
    const index = request.site.params.findIndex(
      (parameter) => bindingReach({ identifier, parameter }) === "inside",
    );
    const parameter = request.site.params[index];
    return parameter === undefined || parameter.type === "TSParameterProperty"
      ? []
      : [
          {
            index,
            kind: bindingKindOf(parameter),
            identifier,
            read: variable.references.some(
              (reference) => valueUse({ reference, sourceCode: request.sourceCode }) === "read",
            ),
          },
        ];
  });

const mapClassToOwnership = (classSite: SyntaxNode | undefined): "owned" | "shared" =>
  classSite !== undefined &&
  readNode(classSite["superClass"]) === undefined &&
  readNodes(classSite["implements"]).length === 0
    ? "owned"
    : "shared";

const KEEPING_USES: readonly { readonly holder: string; readonly position: string }[] = [
  { holder: "CallExpression", position: "callee" },
  { holder: "NewExpression", position: "callee" },
  { holder: "MemberExpression", position: "object" },
  { holder: "MemberExpression", position: "property" },
  { holder: "UnaryExpression", position: "argument" },
  { holder: "BinaryExpression", position: "left" },
  { holder: "BinaryExpression", position: "right" },
  { holder: "JSXMemberExpression", position: "object" },
  { holder: "ExportSpecifier", position: "local" },
  { holder: "ExportDefaultDeclaration", position: "declaration" },
  { holder: "TSExportAssignment", position: "expression" },
];

const mapMemberToBinding = (holder: SyntaxNode): "bound" | "other" => {
  const property = readNode(holder["property"]);
  const name = holder["computed"] === true ? property?.["value"] : property?.["name"];
  return name === "bind" ? "bound" : "other";
};

const mapIdentifierToUse = (identifier: Identifier): "handed-over" | "kept" => {
  const { parent } = identifier;
  const isKept =
    parent["key"] === identifier ||
    KEEPING_USES.some(
      ({ holder, position }) => parent.type === holder && parent[position] === identifier,
    );
  return isKept && mapMemberToBinding(parent) === "other" ? "kept" : "handed-over";
};

const mapBindingToOwnership = (request: {
  readonly holders: readonly SyntaxNode[];
  readonly sourceCode: SourceCode;
}): "owned" | "shared" =>
  request.holders
    .flatMap((holder) => request.sourceCode.getDeclaredVariables(holder))
    .some(
      ({ defs, references }) =>
        defs.every(({ type }) => type !== "Parameter") &&
        references.some(
          (reference) =>
            valueUse({ reference, sourceCode: request.sourceCode }) === "read" &&
            mapIdentifierToUse(reference.identifier) === "handed-over",
        ),
    )
    ? "shared"
    : "owned";

const mapSiteToOwnership = (request: {
  readonly site: FunctionSite;
  readonly sourceCode: SourceCode;
}): "owned" | "shared" => {
  const { site, sourceCode } = request;
  const { parent } = site;
  if (site.type === "FunctionDeclaration")
    return mapBindingToOwnership({ holders: [site], sourceCode });
  if (parent.type === "MethodDefinition")
    return mapClassToOwnership(readNode(readNode(parent["parent"])?.["parent"]));
  if (parent.type !== "VariableDeclarator") return "shared";
  return readNode(readNode(parent["id"])?.["typeAnnotation"]) === undefined
    ? mapBindingToOwnership({ holders: [parent, site], sourceCode })
    : "shared";
};

const observeParameters = (request: {
  readonly context: UnreadRuleContext;
  readonly site: FunctionSite;
}): void => {
  const { context, site } = request;
  const parent = site.parent;
  if (
    (parent.type === "MethodDefinition" || parent.type === "Property") &&
    parent["kind"] === "set"
  )
    return;
  if (
    site.type !== "ArrowFunctionExpression" &&
    context.sourceCode
      .getScope(site)
      .variables.some(
        (variable) =>
          variable.name === "arguments" &&
          variable.defs.length === 0 &&
          variable.references.some((reference) => reference.access === "read"),
      )
  )
    return;
  const parameterBindings = parameterBindingsOf({ site, sourceCode: context.sourceCode });
  const lastRead = parameterBindings.reduce(
    (latest, binding) => (binding.read ? Math.max(latest, binding.index) : latest),
    site.params.findLastIndex((parameter) => parameter.type === "TSParameterProperty"),
  );
  const leadingJudged =
    context.leading === "own-signatures" &&
    mapSiteToOwnership({ site, sourceCode: context.sourceCode }) === "owned";
  parameterBindings.forEach(({ index, kind, identifier, read }) => {
    if (!read && (kind === "destructured" || index >= lastRead || leadingJudged)) {
      context.report({ node: identifier, messageId: "unread", data: { name: identifier.name } });
    }
  });
};

const createParameterListeners = (
  pluginContext: PluginContext,
): Readonly<Record<string, (site: FunctionSite) => void>> => {
  const context = createRuleContext(pluginContext);
  const observe = (site: FunctionSite) => observeParameters({ context, site });
  return Object.fromEntries(FUNCTION_SITE_TYPES.map((event) => [event, observe]));
};

const unreadParameter: {
  readonly meta: RuleMeta;
  readonly create: (
    context: PluginContext,
  ) => Readonly<Record<string, (site: FunctionSite) => void>>;
} = {
  meta: {
    type: "problem",
    docs: { description: "Find unread function parameters and destructured fields" },
    schema: [z.toJSONSchema(leadingOptionSchema, { target: "draft-07" })],
    messages: {
      unread:
        "The signature asks callers to supply {{name}}, but the unit never reads it. Callers build input that does not affect the result.",
    },
  },
  create: createParameterListeners,
};

export default {
  meta: { name: "hone-wide-input", version: "0.0.0-local" },
  rules: { "unread-parameter": unreadParameter },
};
