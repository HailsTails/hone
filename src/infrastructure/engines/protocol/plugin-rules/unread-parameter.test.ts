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
    options: [],
    source:
      "const delivery = (order: Order, _options: Options) => order.id;\nconst send = ({ order, options }: Input) => order.id;",
    expectedLines: [1, 2],
  },
  {
    name: "an unread slot before a value the callback reads",
    fileName: "src/order.ts",
    options: [],
    source: "const delivery = (_error: Error, order: Order) => order.id;",
    expectedLines: [],
  },
  {
    name: "unread destructured bindings before a parameter that is read",
    fileName: "src/order.ts",
    options: [],
    source:
      "const delivery = ({ order, options }: Input, log: Log) => log(order);\nconst send = ([order, options]: Pair = fallback, log: Log) => log(order);",
    expectedLines: [1, 2],
  },
  {
    name: "setters must declare one parameter",
    fileName: "src/order.ts",
    options: [],
    source:
      "class Delivery { set order(input: Order) {} }\nconst delivery = { set order(input: Order) {} };",
    expectedLines: [],
  },
  {
    name: "unread parameters on class and object methods",
    fileName: "src/order.ts",
    options: [],
    source:
      "class Delivery { send(order: Order) { return 1; } }\nconst delivery = { send(order: Order) { return 1; } };",
    expectedLines: [1, 2],
  },
  {
    name: "found through nested closures but not through shadowed names",
    fileName: "src/order.ts",
    options: [],
    source:
      "const outer = (order: Order) => () => order.id;\nconst inner = (order: Order) => (order: Order) => order.id;",
    expectedLines: [2],
  },
  {
    name: "a write, type query or type predicate is not a value read",
    fileName: "src/order.ts",
    options: [],
    source:
      "function load(order: Order) { order = fresh(); }\nfunction send(order: Order) { type Shape = typeof order; return {} satisfies Partial<Shape>; }\nconst isOrder = (value: unknown): value is Order => true;\nfunction assertOrder(value: unknown): asserts value is Order {}",
    expectedLines: [1, 2, 3, 4],
  },
  {
    name: "overload declarations and signatures have no body to read",
    fileName: "src/order.ts",
    options: [],
    source:
      "declare function delivery(order: Order): string;\ntype Delivery = (input: Order) => string;",
    expectedLines: [],
  },
  {
    name: "standalone parameter updates do not constitute a read",
    fileName: "src/order.ts",
    options: [],
    source:
      "function increment(value: number) { value++; }\nfunction add(value: number) { value += 1; }\nfunction returnPrevious(value: number) { return value++; }",
    expectedLines: [1, 2],
  },
  {
    name: "a function can read its parameters through arguments",
    fileName: "src/order.ts",
    options: [],
    source:
      "function read(order: Order) { return arguments[0]; }\nfunction forward(order: Order) { publish(arguments); }",
    expectedLines: [],
  },
  {
    name: "a this parameter supplies the receiver type",
    fileName: "src/order.ts",
    options: [],
    source: "function load(this: OrderStore) { return this.order; }",
    expectedLines: [],
  },
  {
    name: "constructor parameter properties initialise fields",
    fileName: "src/order.ts",
    options: [],
    source:
      "class Delivery { constructor(config: Config, private readonly repo: Repo) {} find() { return this.repo.find(); } }",
    expectedLines: [],
  },
  {
    name: "bindings beside rest keep values out of the remainder",
    fileName: "src/order.ts",
    options: [],
    source:
      "const omit = ({ order, ...rest }: Input) => rest;\nconst tail = ([first, ...rest]: Input) => rest;",
    expectedLines: [],
  },
  {
    name: "defaulted bindings beside rest keep values out of the remainder",
    fileName: "src/order.ts",
    options: [],
    source: "const omit = ({ order = fallback, ...rest }: Input) => rest;",
    expectedLines: [],
  },
  {
    name: "an unread nested binding does not change its containing rest object",
    fileName: "src/order.ts",
    options: [],
    source: "const omit = ({ order: { number }, ...rest }: Input) => rest;",
    expectedLines: [1],
  },
  {
    name: "unread parameters on function declarations, function expressions and arrow functions",
    fileName: "src/order.ts",
    options: [],
    source:
      "function load(order: Order) { return 1; }\nconst send = function (order: Order) { return 1; };\nconst ship = (order: Order) => 1;",
    expectedLines: [1, 2, 3],
  },
  {
    name: "a leading unread parameter of a declaration, a plain class method and an unannotated const, when own signatures are judged",
    fileName: "src/label.ts",
    options: [{ leading: "own-signatures" }],
    source:
      "function label(first: string, last: string) { return last; }\nclass Labels { label(first: string, last: string) { return last; } }\nconst label2 = (first: string, last: string) => last;",
    expectedLines: [1, 2, 3],
  },
  {
    name: "a leading unread parameter of a declaration, when callers may set it",
    fileName: "src/label.ts",
    options: [],
    source: "function title(prefix: string, name: string) { return name; }",
    expectedLines: [],
  },
  {
    name: "a declaration that hands its own read parameter to a call, when own signatures are judged",
    fileName: "src/label.ts",
    options: [{ leading: "own-signatures" }],
    source: "function forward(first: string, last: string) { return send(last); }",
    expectedLines: [1],
  },
  {
    name: "a const and a declaration the unit calls itself, when own signatures are judged",
    fileName: "src/label.ts",
    options: [{ leading: "own-signatures" }],
    source:
      'const join = (first: string, last: string) => last;\njoin("a", "b");\nfunction pick(first: string, last: string) { return last; }\npick("a", "b");',
    expectedLines: [1, 3],
  },
  {
    name: "a callback passed as an argument, an annotated handler, and methods of classes that implement or extend, when own signatures are judged",
    fileName: "src/label.ts",
    options: [{ leading: "own-signatures" }],
    source:
      "items.map((item: Item, index: number) => index);\nitems.map(function (item: Item, index: number) { return index; });\nconst onError: Handler = (error: Error, order: Order) => order.id;\nclass Sender implements Port { send(order: Order, log: Log) { return log; } }\nclass Child extends Base { send(order: Order, log: Log) { return log; } }",
    expectedLines: [],
  },
  {
    name: "a const or a declaration handed by name to a call or a constructor, when own signatures are judged",
    fileName: "src/label.ts",
    options: [{ leading: "own-signatures" }],
    source:
      "const byIndex = (item: string, index: number) => index;\nitems.map(byIndex);\nfunction reach(item: string, index: number) { return index; }\nitems.map(reach);\nconst health = (request: Request, response: Response) => response;\nnew Route(health);",
    expectedLines: [],
  },
  {
    name: "a const or a declaration handed over as an object's property value, when own signatures are judged",
    fileName: "src/label.ts",
    options: [{ leading: "own-signatures" }],
    source:
      "function route(request: Request, response: Response) { return response; }\nrouter.route({ handler: route });\nconst health = (request: Request, response: Response) => response;\nexport const routes = { health };",
    expectedLines: [],
  },
  {
    name: "a const or a declaration handed over in a list, when own signatures are judged",
    fileName: "src/label.ts",
    options: [{ leading: "own-signatures" }],
    source:
      "function route(request: Request, response: Response) { return response; }\nconst health = (request: Request, response: Response) => response;\nexport const steps = [route, health];",
    expectedLines: [],
  },
  {
    name: "a function called inside an object or a list, read as a computed key or assigned from an object, when own signatures are judged",
    fileName: "src/label.ts",
    options: [{ leading: "own-signatures" }],
    source:
      'function pick(first: string, last: string) { return last; }\nexport const picked = { last: pick("a", "b") };\nconst join = (first: string, last: string) => last;\nexport const joined = [join("a", "b")];\nfunction key(first: string, last: string) { return last; }\nexport const keyed = { [key]: 1 };\nlet send = (first: string, last: string) => last;\n({ last: send } = source);',
    expectedLines: [1, 3, 5, 7],
  },
  {
    name: "a function handed over in JSX, as a prop, a child or the element itself, when own signatures are judged",
    fileName: "src/label.tsx",
    options: [{ leading: "own-signatures" }],
    source:
      'function choose(first: string, last: string) { return last; }\nfunction render(first: string, last: string) { return last; }\nfunction Row(first: string, last: string) { return last; }\nexport const list = <List onChoose={choose}>{render}</List>;\nexport const row = <Row label="a" />;',
    expectedLines: [],
  },
  {
    name: "a function handed over through a type wrapper, when own signatures are judged",
    fileName: "src/label.tsx",
    options: [{ leading: "own-signatures" }],
    source:
      "function choose(first: string, last: string) { return last; }\nfunction render(first: string, last: string) { return last; }\nfunction close(first: string, last: string) { return last; }\nuse(choose as Handler);\nuse({ render: render satisfies Handler });\nuse(close!);",
    expectedLines: [],
  },
  {
    name: "a function assigned, returned, chosen between, defaulted to or bound to its first values, when own signatures are judged",
    fileName: "src/label.tsx",
    options: [{ leading: "own-signatures" }],
    source:
      'function choose(first: string, last: string) { return last; }\nfunction render(first: string, last: string) { return last; }\nfunction close(first: string, last: string) { return last; }\nfunction open(first: string, last: string) { return last; }\nfunction send(first: string, last: string) { return last; }\nlist.onChoose = choose;\nexport const pick = () => render;\nuse(ready ? close : other);\nexport const run = (handler: Handler = open) => handler();\nlist.onSend = send.bind(null, "a");',
    expectedLines: [],
  },
  {
    name: "a function read by an operator, as a member, as an index or in its type, or exported, when own signatures are judged",
    fileName: "src/label.tsx",
    options: [{ leading: "own-signatures" }],
    source:
      'function choose(first: string, last: string) { return last; }\nfunction render(first: string, last: string) { return last; }\nfunction close(first: string, last: string) { return last; }\nfunction open(first: string, last: string) { return last; }\nfunction send(first: string, last: string) { return last; }\nfunction label(first: string, last: string) { return last; }\nexport const kind = typeof choose;\nexport const same = render === other;\nclose.displayName = "Close";\nexport const held = map[open];\nexport type Send = typeof send;\nexport { label };',
    expectedLines: [1, 2, 3, 4, 5, 6],
  },
  {
    name: "a function exported as the default, built with new or on the right of an operator, when own signatures are judged",
    fileName: "src/label.tsx",
    options: [{ leading: "own-signatures" }],
    source:
      'function choose(first: string, last: string) { return last; }\nfunction Label(first: string, last: string) { return last; }\nfunction render(first: string, last: string) { return last; }\nnew Label("a", "b");\nexport const same = other === render;\nexport default choose;',
    expectedLines: [1, 2, 3],
  },
  {
    name: "a function used as the key of a class's method, property or accessor, or of a type's, when own signatures are judged",
    fileName: "src/label.ts",
    options: [{ leading: "own-signatures" }],
    source:
      "function choose(first: string, last: string) { return last; }\nfunction render(first: string, last: string) { return last; }\nfunction close(first: string, last: string) { return last; }\nfunction open(first: string, last: string) { return last; }\nfunction send(first: string, last: string) { return last; }\nclass Held { [choose]() {} }\nclass Kept { [render] = 1 }\nclass Read { accessor [close] = 1 }\nabstract class Owed { abstract [open](): void }\ninterface Sent { [send]: string }",
    expectedLines: [1, 2, 3, 4, 5],
  },
  {
    name: "a function whose member is the JSX element, when own signatures are judged",
    fileName: "src/label.tsx",
    options: [{ leading: "own-signatures" }],
    source:
      "function Menu(first: string, last: string) { return last; }\nexport const item = <Menu.Item />;",
    expectedLines: [1],
  },
  {
    name: "a function exported by assignment, when own signatures are judged",
    fileName: "src/label.ts",
    options: [{ leading: "own-signatures" }],
    source: "function choose(first: string, last: string) { return last; }\nexport = choose;",
    expectedLines: [1],
  },
  {
    name: "a function bound to its first values through a quoted name, and one read at an index named bind, when own signatures are judged",
    fileName: "src/label.ts",
    options: [{ leading: "own-signatures" }],
    source:
      'function choose(first: string, last: string) { return last; }\nfunction render(first: string, last: string) { return last; }\nlist.onChoose = choose["bind"](null, "a");\nexport const held = render[bind];',
    expectedLines: [2],
  },
  {
    name: "a named function expression handed over by its inner name, and one that only calls itself, when own signatures are judged",
    fileName: "src/label.ts",
    options: [{ leading: "own-signatures" }],
    source:
      'const choose = function inner(first: string, last: string) { use(inner); return last; };\nconst render = function again(first: string, last: string): string { return last || again("a", "b"); };',
    expectedLines: [2],
  },
  {
    name: "a function rewritten by a list destructuring, when own signatures are judged",
    fileName: "src/label.tsx",
    options: [{ leading: "own-signatures" }],
    source: "let send = (first: string, last: string) => last;\n[send] = source;",
    expectedLines: [1],
  },
  {
    name: "an object literal method, whose positions its holder's type may set, when own signatures are judged",
    fileName: "src/label.ts",
    options: [{ leading: "own-signatures" }],
    source: "const port = { send(order: Order, log: Log) { return log; } };",
    expectedLines: [],
  },
] as const satisfies readonly (Omit<SourceCase, "fileName"> & {
  readonly fileName: string;
  readonly options: readonly unknown[];
})[];

describe("the unread-parameter rule", () => {
  it.each(CASES)(
    "matches the expected unread parameters for $name",
    async ({ fileName, options, ...sourceCase }) => {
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
        options,
        cases: [{ ...sourceCase, fileName: path.value }],
      });

      expect(findings).toEqual({
        outcome: "ok",
        value: [{ caseName: sourceCase.name, flaggedLines: sourceCase.expectedLines }],
      });
    },
  );

  it.each([
    { name: "an option with no leading answer", options: [{}] },
    { name: "a leading answer the rule doesn't know", options: [{ leading: "everywhere" }] },
    {
      name: "a key beside the leading answer",
      options: [{ leading: "own-signatures", scope: "all" }],
    },
  ])("refuses $name", async ({ options }) => {
    const ROOT = absolutePathSchema.parse(`${import.meta.dirname}/../../../../..`);
    const PEERS = defaultEslintToolchainPeers({ installRoot: ROOT, installForm: "source" });
    const loaded = await loadEslintToolchain({ peers: PEERS });
    const loadedPlugin = eslintPluginModuleSchema.parse({ default: plugin }).default;
    const path = createRepoPath("src/label.ts");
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
      options,
      cases: [
        {
          name: "a declaration",
          fileName: path.value,
          source: "function title(prefix: string, name: string) { return name; }",
          expectedLines: [],
        },
      ],
    });

    expect(findings).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "parser-text", parser: "eslint", text: expect.any(String) },
      },
    });
  });
});
