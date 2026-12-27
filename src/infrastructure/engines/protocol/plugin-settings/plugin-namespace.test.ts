import { assert, expect, it } from "vitest";

import { createRuleSetName } from "../../../../domain/rule-set/create-rule-set-name.ts";
import { TOOL_IDENTITY } from "../../../../domain/rule-set/tool-identity.ts";
import {
  createNamespaceOwnershipRefusal,
  createNamespaceRegistrationRefusal,
  PLUGIN_NAMESPACE_SHAPE,
} from "./plugin-namespace.ts";

it.each(["hone", "hone-core", "hone-untyped-value", "acme"])(
  "leaves Hone's own rule set free to use the namespace %s",
  (pluginNamespace) => {
    const ruleSet = TOOL_IDENTITY.ownRuleSet;

    const refusal = createNamespaceOwnershipRefusal({ ruleSet, pluginNamespace });

    expect(refusal).toBeUndefined();
  },
);

it.each(["acme", "acme-extras"])(
  "lets the acme rule set use the namespace %s",
  (pluginNamespace) => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const ruleSet = { name: acme.value };

    const refusal = createNamespaceOwnershipRefusal({ ruleSet, pluginNamespace });

    expect(refusal).toBeUndefined();
  },
);

it.each([
  { pluginNamespace: "hone", kind: "namespace-held-by-hone" },
  { pluginNamespace: "hone-core", kind: "namespace-held-by-hone" },
  { pluginNamespace: "hone-x", kind: "namespace-held-by-hone" },
  { pluginNamespace: "hon", kind: "namespace-not-owned" },
  { pluginNamespace: "honest", kind: "namespace-not-owned" },
  { pluginNamespace: "other", kind: "namespace-not-owned" },
  { pluginNamespace: "acmeco", kind: "namespace-not-owned" },
])(
  "refuses the acme rule set the namespace $pluginNamespace as $kind, with what it may use",
  ({ pluginNamespace, kind }) => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const ruleSet = { name: acme.value };

    const refusal = createNamespaceOwnershipRefusal({ ruleSet, pluginNamespace });

    expect(refusal).toEqual({
      kind,
      namespace: pluginNamespace,
      ruleSet: acme.value,
      prefix: "acme-",
    });
  },
);

it.each(["hone", "hone-core"])(
  "refuses a team's piece the namespace %s, which Hone registers",
  (pluginNamespace) => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const ruleSet = { name: acme.value };

    const refusal = createNamespaceRegistrationRefusal({ ruleSet, pluginNamespace });

    expect(refusal).toEqual({ kind: "namespace-reserved", namespace: pluginNamespace });
  },
);

it.each(["hone-x", "honest", "acme"])(
  "leaves a team's piece the namespace %s, which Hone doesn't register",
  (pluginNamespace) => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const ruleSet = { name: acme.value };

    const refusal = createNamespaceRegistrationRefusal({ ruleSet, pluginNamespace });

    expect(refusal).toBeUndefined();
  },
);

it.each(["hone", "hone-core"])(
  "leaves Hone's own piece free to register the namespace %s",
  (pluginNamespace) => {
    const ruleSet = TOOL_IDENTITY.ownRuleSet;

    const refusal = createNamespaceRegistrationRefusal({ ruleSet, pluginNamespace });

    expect(refusal).toBeUndefined();
  },
);

it.each(["acme", "acme-rules", "a1-b2", "team2-rules"])(
  "takes %j as a plugin namespace",
  (pluginNamespace) => {
    const shaped = PLUGIN_NAMESPACE_SHAPE.test(pluginNamespace);

    expect(shaped).toBe(true);
  },
);

it.each([
  "Acme",
  "1acme",
  "acme-",
  "acme--rules",
  "-acme",
  "acme_rules",
  "acme/rules",
  "team--rules",
  "2team",
])("refuses %j as a plugin namespace", (pluginNamespace) => {
  const shaped = PLUGIN_NAMESPACE_SHAPE.test(pluginNamespace);

  expect(shaped).toBe(false);
});
