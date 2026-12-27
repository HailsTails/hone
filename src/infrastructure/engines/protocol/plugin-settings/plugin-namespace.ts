import type { RuleSetIdentity } from "../../../../domain/rule-set/clause-address-types.ts";
import { createRuleSetFacts } from "../../../../domain/rule-set/rule-set-facts.ts";
import { TOOL_IDENTITY } from "../../../../domain/rule-set/tool-identity.ts";
import type { NamespaceReserved } from "../../../../domain/runner/piece-fault.ts";

export const PLUGIN_NAMESPACE_SHAPE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

const NAMESPACE_SEPARATOR = "-";

type NamespaceClaim = "claimed" | "unclaimed";

const REGISTERED_NAMESPACES: readonly string[] = [
  TOOL_IDENTITY.ownRuleSet,
  TOOL_IDENTITY.reservedEslintNamespace,
];

const mapNamespaceToClaim = (request: {
  readonly owner: string;
  readonly pluginNamespace: string;
}): NamespaceClaim =>
  request.pluginNamespace === request.owner ||
  request.pluginNamespace.startsWith(`${request.owner}${NAMESPACE_SEPARATOR}`)
    ? "claimed"
    : "unclaimed";

export const createNamespaceOwnershipRefusal = (request: {
  readonly ruleSet: RuleSetIdentity;
  readonly pluginNamespace: string;
}): string | undefined => {
  const facts = createRuleSetFacts(request);
  if (facts.checks === "built-in") return undefined;
  const { owner } = facts;
  const permitted = `${owner} or ${owner}${NAMESPACE_SEPARATOR}<name>`;
  if (
    mapNamespaceToClaim({
      owner: TOOL_IDENTITY.ownRuleSet,
      pluginNamespace: request.pluginNamespace,
    }) === "claimed"
  ) {
    return `the plugin namespace ${request.pluginNamespace} belongs to ${TOOL_IDENTITY.name}; the rule set ${owner} must use ${permitted}`;
  }
  return mapNamespaceToClaim({ owner, pluginNamespace: request.pluginNamespace }) === "claimed"
    ? undefined
    : `the plugin namespace ${request.pluginNamespace} is not owned by the rule set ${owner}; use ${permitted}`;
};

export const createNamespaceRegistrationRefusal = (request: {
  readonly ruleSet: RuleSetIdentity;
  readonly pluginNamespace: string;
}): NamespaceReserved | undefined =>
  createRuleSetFacts(request).checks === "pieces" &&
  REGISTERED_NAMESPACES.includes(request.pluginNamespace)
    ? { kind: "namespace-reserved", namespace: request.pluginNamespace }
    : undefined;
