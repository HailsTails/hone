import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import type { SourceCase } from "../../../../domain/rule-set/rule-set-types.ts";
import { absolutePathSchema } from "../../../content-files/absolute-path.ts";
import { eslintPluginModuleSchema } from "../../eslint/runner/pieces/eslint-plugin-schema.ts";
import { createEslintPort } from "../../eslint/runner/toolchain/eslint-instance.ts";
import {
  defaultEslintToolchainPeers,
  loadEslintToolchain,
} from "../../eslint/runner/toolchain/eslint-toolchain.ts";
import { createReusedRuleSourcesPort } from "../../eslint/runner/toolchain/reused-rule-sources.ts";
import plugin from "./unread-parameter.ts";

const CASES = [
  {
    name: "trailing parameters and unread destructured names",
    fileName: "src/order.ts",
    source:
      "const delivery = (order: Order, _options: Options) => order.id;\nconst send = ({ order, options }: Input) => order.id;",
    expectedLines: [1, 2],
  },
  {
    name: "an unread slot before a value the callback reads",
    fileName: "src/order.ts",
    source: "const delivery = (_error: Error, order: Order) => order.id;",
    expectedLines: [],
  },
  {
    name: "unread destructured bindings before a parameter that is read",
    fileName: "src/order.ts",
    source:
      "const delivery = ({ order, options }: Input, log: Log) => log(order);\nconst send = ([order, options]: Pair = fallback, log: Log) => log(order);",
    expectedLines: [1, 2],
  },
  {
    name: "setters must declare one parameter",
    fileName: "src/order.ts",
    source:
      "class Delivery { set order(input: Order) {} }\nconst delivery = { set order(input: Order) {} };",
    expectedLines: [],
  },
  {
    name: "unread parameters on class and object methods",
    fileName: "src/order.ts",
    source:
      "class Delivery { send(order: Order) { return 1; } }\nconst delivery = { send(order: Order) { return 1; } };",
    expectedLines: [1, 2],
  },
  {
    name: "found through nested closures but not through shadowed names",
    fileName: "src/order.ts",
    source:
      "const outer = (order: Order) => () => order.id;\nconst inner = (order: Order) => (order: Order) => order.id;",
    expectedLines: [2],
  },
  {
    name: "a write, type query or type predicate is not a value read",
    fileName: "src/order.ts",
    source:
      "function load(order: Order) { order = fresh(); }\nfunction send(order: Order) { type Shape = typeof order; return {} satisfies Partial<Shape>; }\nconst isOrder = (value: unknown): value is Order => true;\nfunction assertOrder(value: unknown): asserts value is Order {}",
    expectedLines: [1, 2, 3, 4],
  },
  {
    name: "overload declarations and signatures have no body to read",
    fileName: "src/order.ts",
    source:
      "declare function delivery(order: Order): string;\ntype Delivery = (input: Order) => string;",
    expectedLines: [],
  },
  {
    name: "standalone parameter updates do not constitute a read",
    fileName: "src/order.ts",
    source:
      "function increment(value: number) { value++; }\nfunction add(value: number) { value += 1; }\nfunction returnPrevious(value: number) { return value++; }",
    expectedLines: [1, 2],
  },
  {
    name: "a function can read its parameters through arguments",
    fileName: "src/order.ts",
    source:
      "function read(order: Order) { return arguments[0]; }\nfunction forward(order: Order) { publish(arguments); }",
    expectedLines: [],
  },
  {
    name: "a this parameter supplies the receiver type",
    fileName: "src/order.ts",
    source: "function load(this: OrderStore) { return this.order; }",
    expectedLines: [],
  },
  {
    name: "constructor parameter properties initialise fields",
    fileName: "src/order.ts",
    source:
      "class Delivery { constructor(config: Config, private readonly repo: Repo) {} find() { return this.repo.find(); } }",
    expectedLines: [],
  },
  {
    name: "bindings beside rest keep values out of the remainder",
    fileName: "src/order.ts",
    source:
      "const omit = ({ order, ...rest }: Input) => rest;\nconst tail = ([first, ...rest]: Input) => rest;",
    expectedLines: [],
  },
  {
    name: "defaulted bindings beside rest keep values out of the remainder",
    fileName: "src/order.ts",
    source: "const omit = ({ order = fallback, ...rest }: Input) => rest;",
    expectedLines: [],
  },
  {
    name: "an unread nested binding does not change its containing rest object",
    fileName: "src/order.ts",
    source: "const omit = ({ order: { number }, ...rest }: Input) => rest;",
    expectedLines: [1],
  },
  {
    name: "unread parameters on function declarations, function expressions and arrow functions",
    fileName: "src/order.ts",
    source:
      "function load(order: Order) { return 1; }\nconst send = function (order: Order) { return 1; };\nconst ship = (order: Order) => 1;",
    expectedLines: [1, 2, 3],
  },
] as const satisfies readonly (Omit<SourceCase, "fileName"> & { readonly fileName: string })[];

describe("the unread-parameter rule", () => {
  it.each(CASES)(
    "matches the expected unread parameters for $name",
    async ({ fileName, ...sourceCase }) => {
      const ROOT = absolutePathSchema.parse(`${import.meta.dirname}/../../../../..`);
      const PEERS = defaultEslintToolchainPeers({ installRoot: ROOT, installForm: "source" });
      const loaded = await loadEslintToolchain({ peers: PEERS });
      const loadedPlugin = eslintPluginModuleSchema.parse({ default: plugin }).default;
      const path = createRepoPath(fileName);
      assert(path.outcome === "ok");
      assert(loaded.outcome === "ok");
      const eslint = createEslintPort({
        toolchain: loaded.value,
        reusedRuleSources: createReusedRuleSourcesPort(PEERS),
      });

      const findings = await eslint.lintSourceCases({
        cwd: ROOT,
        plugin: loadedPlugin,
        pluginNamespace: "hone",
        rule: "unread-parameter",
        options: [],
        cases: [{ ...sourceCase, fileName: path.value }],
      });

      expect(findings).toEqual({
        outcome: "ok",
        value: [{ caseName: sourceCase.name, flaggedLines: sourceCase.expectedLines }],
      });
    },
  );
});
