import { describe, expect, it, vi } from "vitest";

import createNamespacePlugin from "./namespace-plugin.ts";

describe("createNamespacePlugin", () => {
  it("gives a plugin named by its namespace holding the rules it was given", () => {
    const classAuthoring = { create: () => ({}) };
    const extraneousClass = { create: () => ({}) };

    const plugin = createNamespacePlugin({
      namespace: "hone",
      rules: { "no-class-authoring": classAuthoring, "no-extraneous-class": extraneousClass },
    });

    expect(plugin).toEqual({
      meta: { name: "hone" },
      rules: { "no-class-authoring": classAuthoring, "no-extraneous-class": extraneousClass },
    });
  });

  it("gives the same plugin again for the same namespace and the same rule objects", () => {
    const classAuthoring = { create: () => ({}) };
    const extraneousClass = { create: () => ({}) };
    const first = createNamespacePlugin({
      namespace: "hone",
      rules: { "no-class-authoring": classAuthoring, "no-extraneous-class": extraneousClass },
    });

    const second = createNamespacePlugin({
      namespace: "hone",
      rules: { "no-extraneous-class": extraneousClass, "no-class-authoring": classAuthoring },
    });

    expect(second).toBe(first);
  });

  it("gives a new plugin when one rule is a different object", () => {
    const classAuthoring = { create: () => ({}) };
    const first = createNamespacePlugin({
      namespace: "hone",
      rules: {
        "no-class-authoring": classAuthoring,
        "no-extraneous-class": { create: () => ({}) },
      },
    });

    const second = createNamespacePlugin({
      namespace: "hone",
      rules: {
        "no-class-authoring": classAuthoring,
        "no-extraneous-class": { create: () => ({}) },
      },
    });

    expect(second).not.toBe(first);
  });

  it("gives a new plugin when the namespace differs", () => {
    const implicitAnyLet = { create: () => ({}) };
    const first = createNamespacePlugin({
      namespace: "hone-untyped-value",
      rules: { "implicit-any-let": implicitAnyLet },
    });

    const second = createNamespacePlugin({
      namespace: "hone",
      rules: { "implicit-any-let": implicitAnyLet },
    });

    expect(second).not.toBe(first);
  });

  it("gives a new plugin when the same rule objects are held under other names", () => {
    const implicitAnyLet = { create: () => ({}) };
    const first = createNamespacePlugin({
      namespace: "hone-untyped-value",
      rules: { "implicit-any-let": implicitAnyLet },
    });

    const second = createNamespacePlugin({
      namespace: "hone-untyped-value",
      rules: { "no-implicit-any-let": implicitAnyLet },
    });

    expect(second).not.toBe(first);
  });

  it("leaves out a selected rule its module does not hold", () => {
    const classAuthoring = { create: () => ({}) };

    const plugin = createNamespacePlugin({
      namespace: "hone",
      rules: { "no-class-authoring": classAuthoring, "no-for-of": undefined },
    });

    expect(plugin).toStrictEqual({
      meta: { name: "hone" },
      rules: { "no-class-authoring": classAuthoring },
    });
  });

  it("gives the same plugin again when a selected rule its module does not hold is given again", () => {
    const classAuthoring = { create: () => ({}) };
    const first = createNamespacePlugin({
      namespace: "hone",
      rules: { "no-class-authoring": classAuthoring, "no-for-of": undefined },
    });

    const second = createNamespacePlugin({
      namespace: "hone",
      rules: { "no-class-authoring": classAuthoring, "no-for-of": undefined },
    });

    expect(second).toBe(first);
  });

  it("gives two packages the same plugin when each selects different rules of the same modules", () => {
    const classes = {
      rules: {
        "no-class-authoring": { create: () => ({}) },
        "no-extraneous-class": { create: () => ({}) },
      },
    };
    const loops = {
      rules: { "no-for-of": { create: () => ({}) }, "no-while": { create: () => ({}) } },
    };
    const first = createNamespacePlugin({
      namespace: "team",
      plugins: [classes, loops],
      selected: { "no-class-authoring": 0, "no-for-of": 1 },
    });

    const second = createNamespacePlugin({
      namespace: "team",
      plugins: [classes, loops],
      selected: { "no-extraneous-class": 0, "no-while": 1 },
    });

    expect(second).toBe(first);
    expect(first).toStrictEqual({
      meta: { name: "team" },
      rules: { ...classes.rules, ...loops.rules },
    });
  });

  it("gives one plugin to packages that agree on each rule both select, when its modules hold rules of the same names", () => {
    const eslint = {
      rules: { "max-params": { create: () => ({}) }, "no-shadow": { create: () => ({}) } },
    };
    const typescript = {
      rules: {
        "max-params": { create: () => ({}) },
        "no-shadow": { create: () => ({}) },
        "no-namespace": { create: () => ({}) },
      },
    };
    const first = createNamespacePlugin({
      namespace: "agreed-limits",
      plugins: [eslint, typescript],
      selected: { "no-namespace": 1 },
    });

    const second = createNamespacePlugin({
      namespace: "agreed-limits",
      plugins: [eslint, typescript],
      selected: { "max-params": 1, "no-shadow": 1 },
    });

    expect(second).toBe(first);
    expect(first.rules).toStrictEqual(typescript.rules);
  });

  it("gives a new plugin when two packages select a rule of one name from different modules, and leaves the first as it was", () => {
    const eslint = { rules: { "max-params": { create: () => ({}) } } };
    const typescript = {
      rules: { "max-params": { create: () => ({}) }, "no-namespace": { create: () => ({}) } },
    };
    const first = createNamespacePlugin({
      namespace: "opposed-limits",
      plugins: [eslint, typescript],
      selected: { "max-params": 0 },
    });

    const second = createNamespacePlugin({
      namespace: "opposed-limits",
      plugins: [eslint, typescript],
      selected: { "max-params": 1 },
    });

    expect(second).not.toBe(first);
    expect(first.rules["max-params"]).toBe(eslint.rules["max-params"]);
  });

  it.each<{ readonly sibling: string; readonly selected: Readonly<Record<string, number>> }>([
    { sibling: "neutral", selected: { local: 1 } },
    { sibling: "present", selected: { local: 1, "no-debugger": 0 } },
  ])(
    "leaves an explicitly missing rule out in either order with a $sibling import",
    ({ sibling, selected }) => {
      const eslint = { rules: { "no-debugger": { create: () => ({}) } } };
      const local = { rules: { local: { create: () => ({}) } } };
      const plugins = [eslint, local];
      const missing = { local: 1, "no-debugger": 1 };
      const siblingFirst = { namespace: `${sibling}-first`, plugins };
      const missingFirst = { namespace: `${sibling}-second`, plugins };

      createNamespacePlugin({ ...siblingFirst, selected });
      const laterMissing = createNamespacePlugin({ ...siblingFirst, selected: missing });
      const earlierMissing = createNamespacePlugin({ ...missingFirst, selected: missing });
      createNamespacePlugin({ ...missingFirst, selected });
      const heldLater = Object.hasOwn(laterMissing.rules, "no-debugger");
      const heldEarlier = Object.hasOwn(earlierMissing.rules, "no-debugger");

      expect(heldLater).toBe(false);
      expect(heldEarlier).toBe(false);
    },
  );

  it("keeps a missing selection when a compatible cached plugin is extended", () => {
    const eslint = { rules: { "no-debugger": { create: () => ({}) } } };
    const alternate = { rules: { "no-debugger": { create: () => ({}) } } };
    const local = { rules: { local: { create: () => ({}) } } };
    const composition = { namespace: "later-present", plugins: [eslint, alternate, local] };

    const neutral = createNamespacePlugin({ ...composition, selected: { local: 2 } });
    const missing = createNamespacePlugin({ ...composition, selected: { "no-debugger": 2 } });
    const present = createNamespacePlugin({ ...composition, selected: { "no-debugger": 0 } });
    const held = Object.hasOwn(missing.rules, "no-debugger");

    expect(missing).toBe(neutral);
    expect(held).toBe(false);
    expect(present.rules["no-debugger"]).toBe(eslint.rules["no-debugger"]);
  });

  it("gives each of two namespaces its own combined plugin again, whichever was asked for last", () => {
    const classes = { rules: { "no-class-authoring": { create: () => ({}) } } };
    const loops = { rules: { "no-for-of": { create: () => ({}) } } };
    const composition = { plugins: [classes, loops], selected: { "no-class-authoring": 0 } };
    const first = createNamespacePlugin({ namespace: "first-team", ...composition });
    const second = createNamespacePlugin({ namespace: "second-team", ...composition });

    const firstAgain = createNamespacePlugin({ namespace: "first-team", ...composition });
    const secondAgain = createNamespacePlugin({ namespace: "second-team", ...composition });

    expect(second).not.toBe(first);
    expect(firstAgain).toBe(first);
    expect(secondAgain).toBe(second);
  });

  it("gives a new plugin when the same modules come in another order", () => {
    const classes = { rules: { "no-class-authoring": { create: () => ({}) } } };
    const loops = { rules: { "no-for-of": { create: () => ({}) } } };
    const first = createNamespacePlugin({
      namespace: "ordered-team",
      plugins: [classes, loops],
      selected: { "no-class-authoring": 0 },
    });

    const second = createNamespacePlugin({
      namespace: "ordered-team",
      plugins: [loops, classes],
      selected: { "no-class-authoring": 1 },
    });

    expect(second).not.toBe(first);
  });

  it("reads no rule that neither package selects, asked for once or again", () => {
    const forOf = { create: () => ({}) };
    const loops = { "no-for-of": forOf };
    const readUnused = vi.spyOn(loops, "no-for-of", "get").mockReturnValue(forOf);
    const classes = {
      rules: { "no-class-authoring": { create: () => ({}) }, "no-this": { create: () => ({}) } },
    };
    const first = createNamespacePlugin({
      namespace: "quiet-team",
      plugins: [classes, { rules: loops }],
      selected: { "no-class-authoring": 0 },
    });

    createNamespacePlugin({
      namespace: "quiet-team",
      plugins: [classes, { rules: loops }],
      selected: { "no-this": 0 },
    });

    expect(readUnused).not.toHaveBeenCalled();
    expect(first.rules["no-for-of"]).toBe(forOf);
  });

  it("gives a new plugin when the modules differ", () => {
    const classes = { rules: { "no-class-authoring": { create: () => ({}) } } };
    const loops = { rules: { "no-for-of": { create: () => ({}) } } };
    const types = { rules: { "no-enum": { create: () => ({}) } } };
    const first = createNamespacePlugin({
      namespace: "varied-team",
      plugins: [classes, loops],
      selected: { "no-class-authoring": 0 },
    });

    const second = createNamespacePlugin({
      namespace: "varied-team",
      plugins: [classes, types],
      selected: { "no-class-authoring": 0 },
    });

    expect(second).not.toBe(first);
    expect(second.rules).toStrictEqual({ ...classes.rules, ...types.rules });
  });

  it("gives a new plugin when one module more is drawn on", () => {
    const classes = { rules: { "no-class-authoring": { create: () => ({}) } } };
    const loops = { rules: { "no-for-of": { create: () => ({}) } } };
    const types = { rules: { "no-enum": { create: () => ({}) } } };
    const first = createNamespacePlugin({
      namespace: "growing-team",
      plugins: [classes, loops],
      selected: { "no-class-authoring": 0 },
    });

    const second = createNamespacePlugin({
      namespace: "growing-team",
      plugins: [classes, loops, types],
      selected: { "no-class-authoring": 0 },
    });

    expect(second).not.toBe(first);
    expect(first.rules).toStrictEqual({ ...classes.rules, ...loops.rules });
  });
});
