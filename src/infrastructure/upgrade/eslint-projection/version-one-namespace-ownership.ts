import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import type { NamespaceUnowned } from "../../../domain/runner/piece-fault.ts";

const NAMESPACE_SEPARATOR = "-";

type NamespaceClaim = "claimed" | "unclaimed";

const mapNamespaceToClaim = (request: {
  readonly owner: string;
  readonly pluginNamespace: string;
}): NamespaceClaim =>
  request.pluginNamespace === request.owner ||
  request.pluginNamespace.startsWith(`${request.owner}${NAMESPACE_SEPARATOR}`)
    ? "claimed"
    : "unclaimed";

export const createNamespaceOwnershipRefusal = (request: {
  readonly address: ClauseAddress;
  readonly pluginNamespace: string;
}): NamespaceUnowned | undefined => {
  const { address, pluginNamespace } = request;
  if (typeof address.ruleSet === "string") {
    return undefined;
  }
  const ruleSet = address.ruleSet.name;
  const unowned = {
    namespace: pluginNamespace,
    ruleSet,
    prefix: `${ruleSet}${NAMESPACE_SEPARATOR}`,
  };
  if (mapNamespaceToClaim({ owner: TOOL_IDENTITY.ownRuleSet, pluginNamespace }) === "claimed") {
    return { kind: "namespace-held-by-hone", ...unowned };
  }
  return mapNamespaceToClaim({ owner: ruleSet, pluginNamespace }) === "claimed"
    ? undefined
    : { kind: "namespace-not-owned", ...unowned };
};
