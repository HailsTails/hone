import { describe, expect, it } from "vitest";

import { editionOf } from "../../../../../domain/rule-set/edition-of.ts";
import { ruleSetNameOf } from "../../../../../domain/rule-set/rule-set-name-of.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { UnavailablePeer } from "../../../../../domain/runner/runner-failure.ts";
import { findUnavailableChecks, mapBindingsToReusedSources } from "./reused-rule-requirements.ts";

describe("mapBindingsToReusedSources", () => {
  it("names each package the selected checks reuse rules from, once", () => {
    const bindings: readonly CheckBinding[] = [
      {
        address: "untyped-value#explicit-any",
        ruleSet: { name: ruleSetNameOf("acme") },
        engine: "eslint",
        checkOptions: { kind: "piece" },
        pieceRoot: "/install/explicit-any",
        settings: { pluginNamespace: "ts", reuses: "typescript-eslint", rule: "no-explicit-any" },
        anchor: { kind: "file" },
        checkSettings: {},
        edition: editionOf("1"),
      },
      {
        address: "positional-parameters#parameter-count",
        ruleSet: { name: ruleSetNameOf("acme") },
        engine: "eslint",
        checkOptions: { kind: "piece" },
        pieceRoot: "/install/parameter-count",
        settings: { pluginNamespace: "ts", reuses: "typescript-eslint", rule: "max-params" },
        anchor: { kind: "file" },
        checkSettings: {},
        edition: editionOf("1"),
      },
      {
        address: "authored-class-or-this#class-keyword",
        ruleSet: { name: ruleSetNameOf("acme") },
        engine: "eslint",
        checkOptions: { kind: "piece" },
        pieceRoot: "/install/class-keyword",
        settings: { pluginNamespace: "hone", pluginModule: "plugin.ts", rule: "class-keyword" },
        anchor: { kind: "file" },
        checkSettings: {},
        edition: editionOf("1"),
      },
    ];

    const sources = mapBindingsToReusedSources({ bindings });

    expect(sources).toEqual(["typescript-eslint"]);
  });
});

describe("findUnavailableChecks", () => {
  it("names each selected check whose reused package is unavailable, with that package", () => {
    const pluginMissing: UnavailablePeer = {
      packageName: "@typescript-eslint/eslint-plugin",
      peer: "optional",
      supported: "^8.73.0",
      found: "not installed",
    };
    const bindings: readonly CheckBinding[] = [
      {
        address: "untyped-value#explicit-any",
        ruleSet: { name: ruleSetNameOf("acme") },
        engine: "eslint",
        checkOptions: { kind: "piece" },
        pieceRoot: "/install/explicit-any",
        settings: { pluginNamespace: "ts", reuses: "typescript-eslint", rule: "no-explicit-any" },
        anchor: { kind: "file" },
        checkSettings: {},
        edition: editionOf("1"),
      },
      {
        address: "rebinding#parameter-reassignment",
        ruleSet: { name: ruleSetNameOf("acme") },
        engine: "eslint",
        checkOptions: { kind: "piece" },
        pieceRoot: "/install/parameter-reassignment",
        settings: { pluginNamespace: "core", reuses: "eslint", rule: "no-param-reassign" },
        anchor: { kind: "file" },
        checkSettings: {},
        edition: editionOf("1"),
      },
    ];

    const unavailable = findUnavailableChecks({
      bindings,
      states: {
        eslint: { state: "read", rules: new Map() },
        "typescript-eslint": { state: "unavailable", peers: [pluginMissing] },
      },
    });

    expect(unavailable).toEqual([{ check: "untyped-value#explicit-any", peers: [pluginMissing] }]);
  });
});
