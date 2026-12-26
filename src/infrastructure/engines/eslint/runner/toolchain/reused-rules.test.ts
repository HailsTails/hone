import { describe, expect, it, vi } from "vitest";

import { createReusedRulePort } from "./reused-rules.ts";

const createsNoVisitor = () => ({});

describe("createReusedRulePort", () => {
  it("reads a core rule from ESLint's rules and a typescript-eslint rule from its plugin's", () => {
    const coreRule = { meta: { type: "suggestion" }, create: createsNoVisitor };
    const typescriptRule = { meta: { type: "problem" }, create: createsNoVisitor };
    const port = createReusedRulePort({
      "typescript-eslint-extended": { state: "unread" },
      eslint: { state: "read", rules: { "no-param-reassign": coreRule } },
      "typescript-eslint": { state: "read", rules: { "max-params": typescriptRule } },
    });

    const core = port.read({ reuses: "eslint", rule: "no-param-reassign" });
    const typescript = port.read({ reuses: "typescript-eslint", rule: "max-params" });

    expect([core, typescript]).toEqual([
      { outcome: "ok", value: { meta: { type: "suggestion" }, create: expect.any(Function) } },
      { outcome: "ok", value: { meta: { type: "problem" }, create: expect.any(Function) } },
    ]);
  });

  it("loads only the rule it reads from a source whose rules load on access", () => {
    const loadMaxParams = vi
      .fn<() => unknown>()
      .mockReturnValue({ meta: { type: "problem" }, create: createsNoVisitor });
    const loadNoShadow = vi.fn<() => unknown>();
    const port = createReusedRulePort({
      "typescript-eslint-extended": { state: "unread" },
      eslint: { state: "read", rules: {} },
      "typescript-eslint": {
        state: "read",
        rules: Object.defineProperties(
          {},
          {
            "max-params": { enumerable: true, get: loadMaxParams },
            "no-shadow": { enumerable: true, get: loadNoShadow },
          },
        ),
      },
    });

    const read = port.read({ reuses: "typescript-eslint", rule: "max-params" });

    expect({
      read,
      maxParams: loadMaxParams.mock.calls,
      noShadow: loadNoShadow.mock.calls,
    }).toEqual({
      read: { outcome: "ok", value: { meta: { type: "problem" }, create: expect.any(Function) } },
      maxParams: [[]],
      noShadow: [],
    });
  });

  it("fails naming a rule whose name the rules record only inherits", () => {
    const port = createReusedRulePort({
      "typescript-eslint-extended": { state: "unread" },
      eslint: { state: "read", rules: {} },
      "typescript-eslint": { state: "read", rules: {} },
    });

    const read = port.read({ reuses: "eslint", rule: "constructor" });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "rule-missing", reuses: "eslint", rule: "constructor" },
    });
  });

  it("fails naming the source a rule needs when that source was not read", () => {
    const port = createReusedRulePort({
      "typescript-eslint-extended": { state: "unread" },
      eslint: { state: "read", rules: {} },
      "typescript-eslint": { state: "unread" },
    });

    const read = port.read({ reuses: "typescript-eslint", rule: "max-params" });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "source-unread", reuses: "typescript-eslint", rule: "max-params" },
    });
  });

  it("fails naming a rule the package does not hold, though another package holds it", () => {
    const port = createReusedRulePort({
      "typescript-eslint-extended": { state: "unread" },
      eslint: { state: "read", rules: {} },
      "typescript-eslint": {
        state: "read",
        rules: { "max-params": { meta: { type: "problem" }, create: createsNoVisitor } },
      },
    });

    const read = port.read({ reuses: "eslint", rule: "max-params" });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "rule-missing", reuses: "eslint", rule: "max-params" },
    });
  });

  it("fails naming a rule that declares it needs type information", () => {
    const typedRule = {
      meta: { type: "problem", docs: { requiresTypeChecking: true } },
      create: createsNoVisitor,
    };
    const port = createReusedRulePort({
      eslint: { state: "read", rules: {} },
      "typescript-eslint": { state: "read", rules: { "no-floating-promises": typedRule } },
      "typescript-eslint-extended": { state: "unread" },
    });

    const read = port.read({ reuses: "typescript-eslint", rule: "no-floating-promises" });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-needs-types",
        reuses: "typescript-eslint",
        rule: "no-floating-promises",
      },
    });
  });

  it("reads a rule that declares it needs no type information", () => {
    const meta = { type: "suggestion", docs: { requiresTypeChecking: false } };
    const port = createReusedRulePort({
      eslint: { state: "read", rules: {} },
      "typescript-eslint": {
        state: "read",
        rules: { "class-methods-use-this": { meta, create: createsNoVisitor } },
      },
      "typescript-eslint-extended": { state: "unread" },
    });

    const read = port.read({ reuses: "typescript-eslint", rule: "class-methods-use-this" });

    expect(read).toEqual({ outcome: "ok", value: { meta, create: expect.any(Function) } });
  });

  it("reads the naming rule, which needs type information only for some options", () => {
    const meta = { type: "suggestion", docs: { requiresTypeChecking: true } };
    const port = createReusedRulePort({
      eslint: { state: "read", rules: {} },
      "typescript-eslint": {
        state: "read",
        rules: { "naming-convention": { meta, create: createsNoVisitor } },
      },
      "typescript-eslint-extended": { state: "unread" },
    });

    const read = port.read({ reuses: "typescript-eslint", rule: "naming-convention" });

    expect(read).toEqual({ outcome: "ok", value: { meta, create: expect.any(Function) } });
  });

  it("fails for a value under the rule's name that is not a rule", () => {
    const port = createReusedRulePort({
      "typescript-eslint-extended": { state: "unread" },
      eslint: {
        state: "read",
        rules: { "no-param-reassign": { create: "not a function" } },
      },
      "typescript-eslint": { state: "read", rules: {} },
    });

    const read = port.read({ reuses: "eslint", rule: "no-param-reassign" });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "rule-missing", reuses: "eslint", rule: "no-param-reassign" },
    });
  });
});
