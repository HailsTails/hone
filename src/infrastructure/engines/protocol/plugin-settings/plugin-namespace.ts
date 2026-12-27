import { createRuleSetFacts } from "../../../../domain/rule-set/rule-set-facts.ts";
import type { RuleSetIdentity } from "../../../../domain/rule-set/rule-set-identity-types.ts";
import { TOOL_IDENTITY } from "../../../../domain/rule-set/tool-identity.ts";
import type { NamespaceReserved, NamespaceUnowned } from "../../../../domain/runner/piece-fault.ts";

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
}): NamespaceUnowned | undefined => {
  const facts = createRuleSetFacts(request);
  if (facts.checks === "built-in") return undefined;
  const { owner } = facts;
  const { pluginNamespace } = request;
  const unowned = {
    namespace: pluginNamespace,
    ruleSet: owner,
    prefix: `${owner}${NAMESPACE_SEPARATOR}`,
  };
  if (mapNamespaceToClaim({ owner: TOOL_IDENTITY.ownRuleSet, pluginNamespace }) === "claimed") {
    return { kind: "namespace-held-by-hone", ...unowned };
  }
  return mapNamespaceToClaim({ owner, pluginNamespace }) === "claimed"
    ? undefined
    : { kind: "namespace-not-owned", ...unowned };
};

export const createNamespaceRegistrationRefusal = (request: {
  readonly ruleSet: RuleSetIdentity;
  readonly pluginNamespace: string;
}): NamespaceReserved | undefined =>
  createRuleSetFacts(request).checks === "pieces" &&
  REGISTERED_NAMESPACES.includes(request.pluginNamespace)
    ? { kind: "namespace-reserved", namespace: request.pluginNamespace }
    : undefined;
