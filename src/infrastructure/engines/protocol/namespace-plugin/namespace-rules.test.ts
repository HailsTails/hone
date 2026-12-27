import { describe, expect, it, vi } from "vitest";

import { createChosenRules, createCombinedRules, createHeldRules } from "./namespace-rules.ts";

describe("createHeldRules", () => {
  it("keeps each selected rule a module holds and leaves out each it does not", () => {
    const classAuthoring = { create: () => ({}) };

    const held = createHeldRules({
      selected: { "no-class-authoring": classAuthoring, "no-for-of": undefined },
    });

    expect(held).toStrictEqual({ "no-class-authoring": classAuthoring });
  });
});

describe("createChosenRules", () => {
  it("takes each selected rule from the plugin it is selected from, and only those", () => {
    const plugins = [
      { rules: { "max-params": "eslint", "no-var": "variable" } },
      { rules: { "max-params": "typescript", "no-namespace": "namespace" } },
    ];

    const chosen = createChosenRules({ plugins, selected: { "max-params": 1, "no-var": 0 } });

    expect(chosen).toStrictEqual({ "max-params": "typescript", "no-var": "variable" });
  });
});

describe("createCombinedRules", () => {
  it("holds every rule of every plugin, whichever are selected", () => {
    const plugins = [
      { rules: { "no-class-authoring": "class", "no-extraneous-class": "static" } },
      { rules: { "no-for-of": "loop" } },
      { rules: { "no-enum": "enum" } },
    ];

    const combined = createCombinedRules({ plugins, selected: { "no-for-of": 1 } });

    expect(combined).toStrictEqual({
      "no-class-authoring": "class",
      "no-extraneous-class": "static",
      "no-for-of": "loop",
      "no-enum": "enum",
    });
  });

  it("takes a selected rule from the plugin it is selected from", () => {
    const plugins = [
      { rules: { "max-params": "eslint" } },
      { rules: { "max-params": "typescript" } },
    ];

    const combined = createCombinedRules({ plugins, selected: { "max-params": 1 } });

    expect(combined).toStrictEqual({ "max-params": "typescript" });
  });

  it.each([
    { count: "two", others: [{ rules: { "max-params": "typescript" } }] },
    {
      count: "three",
      others: [{ rules: { "max-params": "typescript" } }, { rules: { "max-params": "react" } }],
    },
  ])("leaves out a rule name that $count plugins hold when no check selects it", ({ others }) => {
    const plugins = [{ rules: { "max-params": "eslint", "no-var": "variable" } }, ...others];

    const combined = createCombinedRules({ plugins, selected: { "no-var": 0 } });

    expect(combined).toStrictEqual({ "no-var": "variable" });
  });

  it("reads a rule no check selects only when it is used", () => {
    const loops = { "no-for-of": "loop" };
    const readUnused = vi.spyOn(loops, "no-for-of", "get").mockReturnValue("loop");
    const plugins = [{ rules: { "no-var": "variable" } }, { rules: loops }];

    const combined = createCombinedRules({ plugins, selected: { "no-var": 0 } });

    expect(readUnused).not.toHaveBeenCalled();
    expect(combined["no-for-of"]).toBe("loop");
  });

  it("leaves out a selected rule its own plugin does not hold", () => {
    const plugins = [{ rules: { "no-for-of": "loop" } }, {}];

    const combined = createCombinedRules({ plugins, selected: { "no-for-of": 1 } });

    expect(combined).toStrictEqual({});
  });
});
