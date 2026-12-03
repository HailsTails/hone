import { describe, expect, it, vi } from "vitest";

import type { UnavailablePeer } from "../../../../../domain/runner/runner-failure.ts";
import type { ReusedRulePort } from "../pieces/reused-rule-port.ts";
import type { ReusedRuleSourcesPort } from "../pieces/reused-rule-sources-port.ts";
import { createReusedRulePort, readRequiredReusedRules } from "./reused-rules.ts";

const createsNoVisitor = () => ({});

describe("createReusedRulePort", () => {
  it("reads a core rule from ESLint's rules and a typescript-eslint rule from its plugin's", () => {
    const coreRule = { meta: { type: "suggestion" }, create: createsNoVisitor };
    const typescriptRule = { meta: { type: "problem" }, create: createsNoVisitor };
    const port = createReusedRulePort({
      eslint: { state: "read", rules: new Map([["no-param-reassign", coreRule]]) },
      "typescript-eslint": { state: "read", rules: new Map([["max-params", typescriptRule]]) },
    });

    const core = port.read({ reuses: "eslint", rule: "no-param-reassign" });
    const typescript = port.read({ reuses: "typescript-eslint", rule: "max-params" });

    expect([core, typescript]).toEqual([
      { outcome: "ok", value: { meta: { type: "suggestion" }, create: expect.any(Function) } },
      { outcome: "ok", value: { meta: { type: "problem" }, create: expect.any(Function) } },
    ]);
  });

  it("fails naming a rule the package does not hold, though another package holds it", () => {
    const port = createReusedRulePort({
      eslint: { state: "read", rules: new Map() },
      "typescript-eslint": {
        state: "read",
        rules: new Map([["max-params", { meta: { type: "problem" }, create: createsNoVisitor }]]),
      },
    });

    const read = port.read({ reuses: "eslint", rule: "max-params" });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "rule-missing", reuses: "eslint", rule: "max-params" },
    });
  });

  it("fails for a value under the rule's name that is not a rule", () => {
    const port = createReusedRulePort({
      eslint: {
        state: "read",
        rules: new Map([["no-param-reassign", { create: "not a function" }]]),
      },
      "typescript-eslint": { state: "read", rules: new Map() },
    });

    const read = port.read({ reuses: "eslint", rule: "no-param-reassign" });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "rule-missing", reuses: "eslint", rule: "no-param-reassign" },
    });
  });

  it("gives a rule that reports nothing for a source that is not installed", () => {
    const port = createReusedRulePort({
      eslint: { state: "read", rules: new Map() },
      "typescript-eslint": {
        state: "unavailable",
        peers: [
          {
            packageName: "@typescript-eslint/eslint-plugin",
            peer: "optional",
            supported: "^8.73.0",
            found: "not installed",
          },
        ],
      },
    });

    const read = port.read({ reuses: "typescript-eslint", rule: "max-params" });

    expect(read).toEqual({
      outcome: "ok",
      value: { meta: { type: "problem", schema: false }, create: expect.any(Function) },
    });
  });

  it("gives a rule that reports nothing for a source no selected check reuses, so it was not read", () => {
    const port = createReusedRulePort({
      eslint: { state: "unread" },
      "typescript-eslint": { state: "read", rules: new Map() },
    });

    const read = port.read({ reuses: "eslint", rule: "no-param-reassign" });

    expect(read).toEqual({
      outcome: "ok",
      value: { meta: { type: "problem", schema: false }, create: expect.any(Function) },
    });
  });
});

describe("readRequiredReusedRules", () => {
  it("fails as toolchain-unavailable naming the package a required source lacks", async () => {
    const pluginMissing: UnavailablePeer = {
      packageName: "@typescript-eslint/eslint-plugin",
      peer: "optional",
      supported: "^8.73.0",
      found: "not installed",
    };
    const port: ReusedRuleSourcesPort = {
      read: vi.fn<ReusedRuleSourcesPort["read"]>().mockResolvedValue({
        outcome: "ok",
        value: {
          states: {
            eslint: { state: "unread" },
            "typescript-eslint": { state: "unavailable", peers: [pluginMissing] },
          },
          rules: { read: vi.fn<ReusedRulePort["read"]>() },
        },
      }),
    };

    const read = await readRequiredReusedRules({ sources: ["typescript-eslint"], port });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "toolchain-unavailable", peers: [pluginMissing] },
    });
  });

  it("gives the read rules when every required source is read", async () => {
    const rules: ReusedRulePort = { read: vi.fn<ReusedRulePort["read"]>() };
    const port: ReusedRuleSourcesPort = {
      read: vi.fn<ReusedRuleSourcesPort["read"]>().mockResolvedValue({
        outcome: "ok",
        value: {
          states: {
            eslint: { state: "read", rules: new Map() },
            "typescript-eslint": { state: "unread" },
          },
          rules,
        },
      }),
    };

    const read = await readRequiredReusedRules({ sources: ["eslint"], port });

    expect(read).toEqual({ outcome: "ok", value: rules });
  });
});
