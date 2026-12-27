import { describe, expect, it } from "vitest";

import type { LoadedEslintPlugin } from "./eslint-plugin-schema.ts";
import { mergeNamespacePlugins } from "./namespace-plugin.ts";

const createsNoVisitor = () => ({});

describe("mergeNamespacePlugins", () => {
  it("keeps a namespace's one plugin as it is", () => {
    const plugin: LoadedEslintPlugin = {
      meta: { name: "hone" },
      rules: { "no-class-authoring": { meta: { type: "problem" }, create: createsNoVisitor } },
    };

    const merged = mergeNamespacePlugins({
      plugins: [plugin],
      rules: [{ rule: "no-class-authoring", source: 0 }],
    });

    expect(merged).toBe(plugin);
  });

  it("holds every rule of its plugins, each selected rule taken from the plugin it is selected from", () => {
    const classPlugin: LoadedEslintPlugin = {
      rules: {
        "no-class-authoring": { meta: { type: "problem" }, create: createsNoVisitor },
        "no-for-of": { meta: { type: "layout" }, create: createsNoVisitor },
      },
    };
    const loopsPlugin: LoadedEslintPlugin = {
      rules: {
        "no-while": { meta: { type: "problem" }, create: createsNoVisitor },
        "no-class-authoring": { meta: { type: "layout" }, create: createsNoVisitor },
        "no-for-of": { meta: { type: "suggestion" }, create: createsNoVisitor },
      },
    };

    const merged = mergeNamespacePlugins({
      plugins: [classPlugin, loopsPlugin],
      rules: [
        { rule: "no-class-authoring", source: 0 },
        { rule: "no-for-of", source: 1 },
      ],
    });

    expect(merged).toEqual({
      rules: {
        "no-class-authoring": { meta: { type: "problem" }, create: createsNoVisitor },
        "no-for-of": { meta: { type: "suggestion" }, create: createsNoVisitor },
        "no-while": { meta: { type: "problem" }, create: createsNoVisitor },
      },
    });
  });

  it("leaves out a selected rule its plugin does not hold", () => {
    const classPlugin: LoadedEslintPlugin = {
      rules: { "no-class-authoring": { meta: { type: "problem" }, create: createsNoVisitor } },
    };
    const loopsPlugin: LoadedEslintPlugin = { rules: {} };

    const merged = mergeNamespacePlugins({
      plugins: [classPlugin, loopsPlugin],
      rules: [
        { rule: "no-class-authoring", source: 0 },
        { rule: "no-for-of", source: 1 },
      ],
    });

    expect(merged).toStrictEqual({
      rules: { "no-class-authoring": { meta: { type: "problem" }, create: createsNoVisitor } },
    });
  });
});
