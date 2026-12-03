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

    const merged = mergeNamespacePlugins({ plugins: [plugin] });

    expect(merged).toBe(plugin);
  });

  it("holds every rule of each plugin a namespace draws on", () => {
    const classPlugin: LoadedEslintPlugin = {
      rules: { "no-class-authoring": { meta: { type: "problem" }, create: createsNoVisitor } },
    };
    const loopsPlugin: LoadedEslintPlugin = {
      rules: { "no-for-of": { meta: { type: "suggestion" }, create: createsNoVisitor } },
    };

    const merged = mergeNamespacePlugins({ plugins: [classPlugin, loopsPlugin] });

    expect(merged).toEqual({
      rules: {
        "no-class-authoring": { meta: { type: "problem" }, create: createsNoVisitor },
        "no-for-of": { meta: { type: "suggestion" }, create: createsNoVisitor },
      },
    });
  });
});
