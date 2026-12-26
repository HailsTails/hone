import { assert, expect, it } from "vitest";

import { createRuleSetName } from "../../../../domain/rule-set/create-rule-set-name.ts";
import { TOOL_IDENTITY } from "../../../../domain/rule-set/tool-identity.ts";
import {
  createNamespaceOwnershipRefusal,
  createNamespaceRegistrationRefusal,
  PLUGIN_NAMESPACE_SHAPE,
} from "./plugin-namespace.ts";

it.each(["hone", "hone-core", "hone-cd1", "acme"])(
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
  {
    pluginNamespace: "hone",
    refusal:
      "the plugin namespace hone belongs to Hone; the rule set acme must use acme or acme-<name>",
  },
  {
    pluginNamespace: "hone-core",
    refusal:
      "the plugin namespace hone-core belongs to Hone; the rule set acme must use acme or acme-<name>",
  },
  {
    pluginNamespace: "hone-x",
    refusal:
      "the plugin namespace hone-x belongs to Hone; the rule set acme must use acme or acme-<name>",
  },
  {
    pluginNamespace: "hon",
    refusal: "the plugin namespace hon is not owned by the rule set acme; use acme or acme-<name>",
  },
  {
    pluginNamespace: "honest",
    refusal:
      "the plugin namespace honest is not owned by the rule set acme; use acme or acme-<name>",
  },
  {
    pluginNamespace: "other",
    refusal:
      "the plugin namespace other is not owned by the rule set acme; use acme or acme-<name>",
  },
  {
    pluginNamespace: "acmeco",
    refusal:
      "the plugin namespace acmeco is not owned by the rule set acme; use acme or acme-<name>",
  },
])("refuses the acme rule set the namespace $pluginNamespace", ({ pluginNamespace, refusal }) => {
  const acme = createRuleSetName("acme");
  assert(acme.outcome === "ok");
  const ruleSet = { name: acme.value };

  const refused = createNamespaceOwnershipRefusal({ ruleSet, pluginNamespace });

  expect(refused).toBe(refusal);
});

it.each([
  {
    pluginNamespace: "hone",
    refusal: "the plugin namespace hone is reserved for Hone's own rules",
  },
  {
    pluginNamespace: "hone-core",
    refusal: "the plugin namespace hone-core is reserved for Hone's own rules",
  },
  { pluginNamespace: "hone-x", refusal: undefined },
  { pluginNamespace: "honest", refusal: undefined },
  { pluginNamespace: "acme", refusal: undefined },
])(
  "gives a team's piece on the namespace $pluginNamespace the registration refusal $refusal",
  ({ pluginNamespace, refusal }) => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const ruleSet = { name: acme.value };

    const refused = createNamespaceRegistrationRefusal({ ruleSet, pluginNamespace });

    expect(refused).toBe(refusal);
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
