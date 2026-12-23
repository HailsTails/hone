import { assert, describe, expect, it } from "vitest";

import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { createNamespaceOwnershipRefusal } from "./version-one-namespace-ownership.ts";

describe("createNamespaceOwnershipRefusal", () => {
  it.each([
    { address: "CD-14#class-syntax", pluginNamespace: "hone" },
    { address: "CD-14#class-syntax", pluginNamespace: "hone-cd1" },
    { address: "acme/ACME-1#console-calls", pluginNamespace: "acme" },
    { address: "acme/ACME-1#console-calls", pluginNamespace: "acme-extras" },
  ] as const)(
    "lets $address use the namespace $pluginNamespace",
    ({ address, pluginNamespace }) => {
      const clause = createClauseAddress(address);
      assert(clause.outcome === "ok");

      const refusal = createNamespaceOwnershipRefusal({ address: clause.value, pluginNamespace });

      expect(refusal).toBeUndefined();
    },
  );

  it.each([
    { pluginNamespace: "hone", kind: "namespace-held-by-hone" },
    { pluginNamespace: "hone-extras", kind: "namespace-held-by-hone" },
    { pluginNamespace: "other", kind: "namespace-not-owned" },
    { pluginNamespace: "acmeco", kind: "namespace-not-owned" },
  ])(
    "refuses the acme rule set the namespace $pluginNamespace as $kind, with what it may use",
    ({ pluginNamespace, kind }) => {
      const clause = createClauseAddress("acme/ACME-1#console-calls");
      assert(clause.outcome === "ok");
      const ruleSet = createRuleSetName("acme");
      assert(ruleSet.outcome === "ok");

      const refusal = createNamespaceOwnershipRefusal({ address: clause.value, pluginNamespace });

      expect(refusal).toEqual({
        kind,
        namespace: pluginNamespace,
        ruleSet: ruleSet.value,
        prefix: "acme-",
      });
    },
  );
});
