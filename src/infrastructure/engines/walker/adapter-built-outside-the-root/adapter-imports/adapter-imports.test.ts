import { assert, describe, expect, it } from "vitest";

import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { Layer } from "../../../../../domain/settings/conventions.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { FIRST_EDITION } from "../../../../content-files/edition.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { observeWalkerFile } from "../../runner/observe-walker-file.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { WalkerRepository } from "../../runner/pieces/walker-piece.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./adapter-imports.ts";

const BINDING: CheckBinding = {
  address: "adapter-built-outside-the-root#adapter-imports",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/walker/adapter-built-outside-the-root/adapter-imports",
  settingValues: {},
  edition: FIRST_EDITION,
  settings: { module: "adapter-imports.ts" },
  conventions: ["layers"],
};

const LAYERS: readonly Layer[] = [
  { name: "domain", role: "domain", folders: [repoPathSchema.parse("src/domain")], reaches: [] },
  {
    name: "adapters",
    role: "adapters",
    folders: [repoPathSchema.parse("src/adapters")],
    reaches: [],
  },
  {
    name: "application",
    role: "application",
    folders: [repoPathSchema.parse("src/application")],
    reaches: ["domain", "adapters"],
  },
  {
    name: "main",
    role: "root",
    folders: [repoPathSchema.parse("src/main")],
    reaches: ["adapters"],
  },
];

const REPOSITORY = {
  readPresence: () => "present",
  disk: textsDisk({ root: "/repo", texts: {} }),
  testFiles: DEFAULT_TEST_FILES,
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
} satisfies Omit<WalkerRepository, "files">;

const PARSED = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

describe("adapter-imports", () => {
  it.each([
    {
      name: "a call of an adapter's factory",
      file: "src/application/place-order.ts",
      source:
        'import { createOrdersFile } from "../adapters/orders-file.ts";\n\nexport const orders = createOrdersFile();\n',
      hits: [
        {
          file: "src/application/place-order.ts",
          check: "adapter-built-outside-the-root#adapter-imports",
          anchor: { line: 3, column: 22 },
          snippet: "application calls createOrdersFile from adapters: ../adapters/orders-file.ts",
        },
      ],
      applicable: ["adapter-built-outside-the-root#adapter-imports"],
      inapplicable: [],
    },
    {
      name: "a call of a renamed factory, by its local name",
      file: "src/application/place-order.ts",
      source:
        'import { createOrdersFile as openOrders } from "../adapters/orders-file.ts";\n\nexport const orders = openOrders();\n',
      hits: [
        {
          file: "src/application/place-order.ts",
          check: "adapter-built-outside-the-root#adapter-imports",
          anchor: { line: 3, column: 22 },
          snippet: "application calls openOrders from adapters: ../adapters/orders-file.ts",
        },
      ],
      applicable: ["adapter-built-outside-the-root#adapter-imports"],
      inapplicable: [],
    },
    {
      name: "a tagged template of an adapter's export",
      file: "src/application/place-order.ts",
      source:
        'import { ordersQuery } from "../adapters/orders-file.ts";\n\nexport const orders = ordersQuery`all`;\n',
      hits: [
        {
          file: "src/application/place-order.ts",
          check: "adapter-built-outside-the-root#adapter-imports",
          anchor: { line: 3, column: 22 },
          snippet: "application calls ordersQuery from adapters: ../adapters/orders-file.ts",
        },
      ],
      applicable: ["adapter-built-outside-the-root#adapter-imports"],
      inapplicable: [],
    },
    {
      name: "a call through a namespace import",
      file: "src/application/place-order.ts",
      source:
        'import * as files from "../adapters/orders-file.ts";\n\nexport const orders = files.createOrdersFile();\n',
      hits: [
        {
          file: "src/application/place-order.ts",
          check: "adapter-built-outside-the-root#adapter-imports",
          anchor: { line: 3, column: 22 },
          snippet: "application calls files from adapters: ../adapters/orders-file.ts",
        },
      ],
      applicable: ["adapter-built-outside-the-root#adapter-imports"],
      inapplicable: [],
    },
    {
      name: "a new of an adapter's class",
      file: "src/application/place-order.ts",
      source:
        'import { OrdersFile } from "../adapters/orders-file.ts";\n\nexport const orders = new OrdersFile();\n',
      hits: [
        {
          file: "src/application/place-order.ts",
          check: "adapter-built-outside-the-root#adapter-imports",
          anchor: { line: 3, column: 26 },
          snippet: "application calls OrdersFile from adapters: ../adapters/orders-file.ts",
        },
      ],
      applicable: ["adapter-built-outside-the-root#adapter-imports"],
      inapplicable: [],
    },
    {
      name: "a call inside a function",
      file: "src/application/place-order.ts",
      source:
        'import { createOrdersFile } from "../adapters/orders-file.ts";\n\nexport const place = () => createOrdersFile();\n',
      hits: [
        {
          file: "src/application/place-order.ts",
          check: "adapter-built-outside-the-root#adapter-imports",
          anchor: { line: 3, column: 27 },
          snippet: "application calls createOrdersFile from adapters: ../adapters/orders-file.ts",
        },
      ],
      applicable: ["adapter-built-outside-the-root#adapter-imports"],
      inapplicable: [],
    },
    {
      name: "an adapter's constant that is never called",
      file: "src/application/place-order.ts",
      source:
        'import { ORDERS_PATH } from "../adapters/orders-file.ts";\n\nexport const path = ORDERS_PATH;\n',
      hits: [],
      applicable: ["adapter-built-outside-the-root#adapter-imports"],
      inapplicable: [],
    },
    {
      name: "an adapter's type",
      file: "src/application/place-order.ts",
      source:
        'import type { OrdersFile } from "../adapters/orders-file.ts";\n\nexport type Orders = OrdersFile;\n',
      hits: [],
      applicable: ["adapter-built-outside-the-root#adapter-imports"],
      inapplicable: [],
    },
    {
      name: "a call of a domain factory",
      file: "src/application/place-order.ts",
      source:
        'import { createOrder } from "../domain/order.ts";\n\nexport const order = createOrder();\n',
      hits: [],
      applicable: ["adapter-built-outside-the-root#adapter-imports"],
      inapplicable: [],
    },
    {
      name: "a call from a layer that does not reach the adapters",
      file: "src/domain/order.ts",
      source:
        'import { createOrdersFile } from "../adapters/orders-file.ts";\n\nexport const orders = createOrdersFile();\n',
      hits: [],
      applicable: ["adapter-built-outside-the-root#adapter-imports"],
      inapplicable: [],
    },
    {
      name: "a parenthesised callee",
      file: "src/application/place-order.ts",
      source:
        'import { createOrdersFile } from "../adapters/orders-file.ts";\n\nexport const orders = (createOrdersFile)();\n',
      hits: [
        {
          file: "src/application/place-order.ts",
          check: "adapter-built-outside-the-root#adapter-imports",
          anchor: { line: 3, column: 23 },
          snippet: "application calls createOrdersFile from adapters: ../adapters/orders-file.ts",
        },
      ],
      applicable: ["adapter-built-outside-the-root#adapter-imports"],
      inapplicable: [],
    },
    {
      name: "a non-null callee",
      file: "src/application/place-order.ts",
      source:
        'import { createOrdersFile } from "../adapters/orders-file.ts";\n\nexport const orders = createOrdersFile!();\n',
      hits: [
        {
          file: "src/application/place-order.ts",
          check: "adapter-built-outside-the-root#adapter-imports",
          anchor: { line: 3, column: 22 },
          snippet: "application calls createOrdersFile from adapters: ../adapters/orders-file.ts",
        },
      ],
      applicable: ["adapter-built-outside-the-root#adapter-imports"],
      inapplicable: [],
    },
    {
      name: "a new of a parenthesised class",
      file: "src/application/place-order.ts",
      source:
        'import { OrdersStore } from "../adapters/orders-file.ts";\n\nexport const orders = new (OrdersStore)();\n',
      hits: [
        {
          file: "src/application/place-order.ts",
          check: "adapter-built-outside-the-root#adapter-imports",
          anchor: { line: 3, column: 27 },
          snippet: "application calls OrdersStore from adapters: ../adapters/orders-file.ts",
        },
      ],
      applicable: ["adapter-built-outside-the-root#adapter-imports"],
      inapplicable: [],
    },
    {
      name: "an element of a namespace import",
      file: "src/application/place-order.ts",
      source:
        'import * as orders from "../adapters/orders-file.ts";\n\nexport const made = orders["createOrdersFile"]();\n',
      hits: [
        {
          file: "src/application/place-order.ts",
          check: "adapter-built-outside-the-root#adapter-imports",
          anchor: { line: 3, column: 20 },
          snippet: "application calls orders from adapters: ../adapters/orders-file.ts",
        },
      ],
      applicable: ["adapter-built-outside-the-root#adapter-imports"],
      inapplicable: [],
    },
    {
      name: "a call on what an adapter's factory returns, once",
      file: "src/application/place-order.ts",
      source:
        'import { createOrdersFile } from "../adapters/orders-file.ts";\n\nexport const orders = createOrdersFile().write();\n',
      hits: [
        {
          file: "src/application/place-order.ts",
          check: "adapter-built-outside-the-root#adapter-imports",
          anchor: { line: 3, column: 22 },
          snippet: "application calls createOrdersFile from adapters: ../adapters/orders-file.ts",
        },
      ],
      applicable: ["adapter-built-outside-the-root#adapter-imports"],
      inapplicable: [],
    },
    {
      name: "every call of every name of every adapter import",
      file: "src/application/place-order.ts",
      source:
        'import { createOrdersFile, createOrdersCache } from "../adapters/orders-file.ts";\nimport { createClock } from "../adapters/clock.ts";\n\nexport const orders = createOrdersFile();\nexport const clock = createClock();\nexport const cache = createOrdersCache();\n',
      hits: [
        {
          file: "src/application/place-order.ts",
          check: "adapter-built-outside-the-root#adapter-imports",
          anchor: { line: 4, column: 22 },
          snippet: "application calls createOrdersFile from adapters: ../adapters/orders-file.ts",
        },
        {
          file: "src/application/place-order.ts",
          check: "adapter-built-outside-the-root#adapter-imports",
          anchor: { line: 5, column: 21 },
          snippet: "application calls createClock from adapters: ../adapters/clock.ts",
        },
        {
          file: "src/application/place-order.ts",
          check: "adapter-built-outside-the-root#adapter-imports",
          anchor: { line: 6, column: 21 },
          snippet: "application calls createOrdersCache from adapters: ../adapters/orders-file.ts",
        },
      ],
      applicable: ["adapter-built-outside-the-root#adapter-imports"],
      inapplicable: [],
    },
  ] as const)("reads $name", ({ file, source, hits, applicable, inapplicable }) => {
    assert(PARSED.outcome === "ok");
    const filePath = repoPathSchema.parse(file);
    const prepared = check.createPreparedCheck({
      bindings: [BINDING],
      repository: { ...REPOSITORY, files: [filePath] },
      syntaxApi: PARSED.value.syntaxApi,
      layers: LAYERS,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: { file: filePath, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [
        { modulePath: "/install/adapter-imports.ts", bindings: [BINDING], check: prepared.value },
      ],
      parse: PARSED.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: { hits, nativeExceptions: [], inapplicable, applicable },
    });
  });

  it("passes a call of an adapter file that an outside party generates", () => {
    assert(PARSED.outcome === "ok");
    const filePath = repoPathSchema.parse("src/application/place-order.ts");
    const source =
      'import { createOrdersClient } from "../adapters/orders-client.ts";\n\nexport const orders = createOrdersClient();\n';
    const prepared = check.createPreparedCheck({
      bindings: [BINDING],
      repository: { ...REPOSITORY, files: [filePath] },
      syntaxApi: PARSED.value.syntaxApi,
      layers: LAYERS,
      generated: [
        { files: ["src/adapters/orders-client.ts"], outsideParty: "an API client generator" },
      ],
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: { file: filePath, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [
        { modulePath: "/install/adapter-imports.ts", bindings: [BINDING], check: prepared.value },
      ],
      parse: PARSED.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [],
        inapplicable: [],
        applicable: ["adapter-built-outside-the-root#adapter-imports"],
      },
    });
  });

  it.each([
    { name: "finds", generated: [], hits: 1 },
    {
      name: "passes",
      generated: [
        { files: ["src/adapters/orders-client.ts"], outsideParty: "an API client generator" },
      ],
      hits: 0,
    },
  ])(
    "$name a call of an unchecked adapter file imported without its extension",
    ({ generated, hits }) => {
      assert(PARSED.outcome === "ok");
      const filePath = repoPathSchema.parse("src/application/place-order.ts");
      const source =
        'import { createOrdersClient } from "../adapters/orders-client";\n\nexport const orders = createOrdersClient();\n';
      const prepared = check.createPreparedCheck({
        bindings: [BINDING],
        repository: { ...REPOSITORY, files: [filePath] },
        syntaxApi: PARSED.value.syntaxApi,
        layers: LAYERS,
        uncheckedFiles: [repoPathSchema.parse("src/adapters/orders-client.ts")],
        generated,
      });
      assert(prepared.outcome === "ok");

      const observed = observeWalkerFile({
        file: { file: filePath, readText: () => ({ outcome: "ok", value: source }) },
        pieces: [
          { modulePath: "/install/adapter-imports.ts", bindings: [BINDING], check: prepared.value },
        ],
        parse: PARSED.value,
        escapes: [],
      });

      assert(observed.outcome === "ok");
      expect(observed.value.hits).toHaveLength(hits);
    },
  );

  it.each([
    {
      name: "a checked",
      checked: [repoPathSchema.parse("src/adapters/package.json")],
      unchecked: [],
    },
    {
      name: "an unchecked",
      checked: [],
      unchecked: [repoPathSchema.parse("src/adapters/package.json")],
    },
  ])(
    "finds a call of a workspace package whose $name manifest sits in an adapters layer",
    ({ checked, unchecked }) => {
      assert(PARSED.outcome === "ok");
      const filePath = repoPathSchema.parse("src/application/place-order.ts");
      const rootManifest = repoPathSchema.parse("package.json");
      const source =
        'import { readOrders } from "@acme/orders-file";\n\nexport const orders = readOrders();\n';
      const prepared = check.createPreparedCheck({
        bindings: [BINDING],
        repository: {
          ...REPOSITORY,
          files: [filePath, rootManifest, ...checked],
          disk: textsDisk({
            root: "/repo",
            texts: {
              "src/application/place-order.ts": source,
              "package.json": '{ "workspaces": ["src/*"] }',
              "src/adapters/package.json": '{ "name": "@acme/orders-file" }',
            },
          }),
        },
        syntaxApi: PARSED.value.syntaxApi,
        layers: LAYERS,
        uncheckedFiles: unchecked,
      });
      assert(prepared.outcome === "ok");

      const observed = observeWalkerFile({
        file: { file: filePath, readText: () => ({ outcome: "ok", value: source }) },
        pieces: [
          { modulePath: "/install/adapter-imports.ts", bindings: [BINDING], check: prepared.value },
        ],
        parse: PARSED.value,
        escapes: [],
      });

      expect(observed).toEqual({
        outcome: "ok",
        value: {
          hits: [
            {
              file: "src/application/place-order.ts",
              check: "adapter-built-outside-the-root#adapter-imports",
              anchor: { line: 3, column: 22 },
              snippet: "application calls readOrders from adapters: @acme/orders-file",
            },
          ],
          nativeExceptions: [],
          inapplicable: [],
          applicable: ["adapter-built-outside-the-root#adapter-imports"],
        },
      });
    },
  );

  it.each([
    { name: "the composition root", file: "src/main/main.ts" },
    { name: "an adapter", file: "src/adapters/orders-cache.ts" },
    { name: "an integration test", file: "src/application/place-order.integration.test.ts" },
    { name: "a unit test", file: "src/application/place-order.test.ts" },
  ] as const)("leaves the calls of $name unjudged", ({ file }) => {
    assert(PARSED.outcome === "ok");
    const filePath = repoPathSchema.parse(file);
    const prepared = check.createPreparedCheck({
      bindings: [BINDING],
      repository: { ...REPOSITORY, files: [filePath] },
      syntaxApi: PARSED.value.syntaxApi,
      layers: LAYERS,
    });
    assert(prepared.outcome === "ok");

    const fileCheck = prepared.value.createFileCheck({
      file: filePath,
      readText: () => ({ outcome: "ok", value: "createOrdersFile();\n" }),
    });

    expect(fileCheck).toEqual({ outcome: "ok", value: { kind: "skipped" } });
  });
});
