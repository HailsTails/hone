import { describe, expect, it } from "vitest";

import {
  mapCheckToVersionOneNamespace,
  mapSpecifierToVersionOneNamespace,
} from "./version-one-plugins.ts";

describe("mapSpecifierToVersionOneNamespace", () => {
  it.each([
    {
      specifier: "@hailstails/hone/mechanisms/eslint/CD-10/cd10/cd10.eslint-plugin.js",
      namespace: "hone-cd10",
    },
    {
      specifier: "@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.js",
      namespace: "hone",
    },
    { specifier: "typescript-eslint", namespace: undefined },
  ])("gives $specifier the namespace $namespace", ({ specifier, namespace }) => {
    const found = mapSpecifierToVersionOneNamespace({ specifier });

    expect(found).toBe(namespace);
  });
});

describe("mapCheckToVersionOneNamespace", () => {
  it.each([
    { check: "untyped-value#implicit-any-let", namespace: "hone-cd1" },
    { check: "long-function#function-length", namespace: "hone-cd41" },
    { check: "authored-class-or-this#static-members-only", namespace: "hone" },
    { check: "wide-input#unread-parameter", namespace: undefined },
  ] as const)("gives $check the namespace $namespace", ({ check, namespace }) => {
    const found = mapCheckToVersionOneNamespace({ check });

    expect(found).toBe(namespace);
  });
});
