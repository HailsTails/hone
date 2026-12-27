import { describe, expect, it } from "vitest";

import {
  createNamespaceComposition,
  findRepeatedRule,
  mapRulesToNamespaceSources,
} from "./namespace-sources.ts";

describe("findRepeatedRule", () => {
  it("finds the second selection of one rule of one namespace", () => {
    const rules = [
      { namespace: "hone", rule: "no-class-authoring", source: "class.ts" },
      { namespace: "loops", rule: "no-class-authoring", source: "loops.ts" },
      { namespace: "hone", rule: "no-class-authoring", source: "other.ts" },
    ];

    const repeated = findRepeatedRule(rules);

    expect(repeated).toEqual({ namespace: "hone", rule: "no-class-authoring", source: "other.ts" });
  });

  it("finds none when every rule of a namespace is selected once", () => {
    const rules = [
      { namespace: "hone", rule: "no-class-authoring", source: "class.ts" },
      { namespace: "hone", rule: "no-extraneous-class", source: "static.ts" },
    ];

    const repeated = findRepeatedRule(rules);

    expect(repeated).toBeUndefined();
  });
});

describe("mapRulesToNamespaceSources", () => {
  it("gives each namespace its distinct sources by key and each selected rule the source it comes from, both in code-unit order", () => {
    const rules = [
      { namespace: "loops", rule: "no-for-of", source: "loops.ts" },
      { namespace: "hone", rule: "no-This", source: "Static.ts" },
      { namespace: "hone", rule: "no-class-authoring", source: "class.ts" },
      { namespace: "hone", rule: "no-extraneous-class", source: "Static.ts" },
    ];

    const namespaces = mapRulesToNamespaceSources({
      rules,
      mapSourceToKey: (source) => source,
    });

    expect(namespaces).toEqual([
      {
        namespace: "loops",
        sources: ["loops.ts"],
        rules: [{ rule: "no-for-of", source: 0 }],
      },
      {
        namespace: "hone",
        sources: ["Static.ts", "class.ts"],
        rules: [
          { rule: "no-This", source: 0 },
          { rule: "no-class-authoring", source: 1 },
          { rule: "no-extraneous-class", source: 0 },
        ],
      },
    ]);
  });
});

describe("createNamespaceComposition", () => {
  it("is the module itself when a namespace has one source", () => {
    const composition = createNamespaceComposition({
      sources: ["class.ts"],
      rules: [{ rule: "no-class-authoring", source: 0 }],
    });

    expect(composition).toStrictEqual({ kind: "module", source: "class.ts" });
  });

  it("combines several sources, with the source each rule is selected from", () => {
    const composition = createNamespaceComposition({
      sources: ["class.ts", "loops.ts"],
      rules: [
        { rule: "no-class-authoring", source: 0 },
        { rule: "no-for-of", source: 1 },
      ],
    });

    expect(composition).toStrictEqual({
      kind: "combined",
      sources: ["class.ts", "loops.ts"],
      selected: { "no-class-authoring": 0, "no-for-of": 1 },
    });
  });
});
