import { describe, expect, it } from "vitest";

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
      namespace: "hone-cd1",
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
      namespace: "hone-cd1",
      rules: { "implicit-any-let": implicitAnyLet },
    });

    const second = createNamespacePlugin({
      namespace: "hone-cd1",
      rules: { "no-implicit-any-let": implicitAnyLet },
    });

    expect(second).not.toBe(first);
  });
});
