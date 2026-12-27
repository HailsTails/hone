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
import { check } from "./adapter-type-imports.ts";

const BINDING: CheckBinding = {
  address: "port-beside-its-adapter#adapter-type-imports",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/walker/port-beside-its-adapter/adapter-type-imports",
  settingValues: {},
  edition: FIRST_EDITION,
  settings: { module: "adapter-type-imports.ts" },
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

describe("adapter-type-imports", () => {
  it.each([
    {
      name: "an import type of the adapter's file",
      file: "src/application/place-order.ts",
      source: 'import type { OrdersPort, OrdersRow } from "../adapters/orders-file.ts";\n',
      hits: [
        {
          file: "src/application/place-order.ts",
          check: "port-beside-its-adapter#adapter-type-imports",
          anchor: { line: 1, column: 44 },
          snippet:
            "application imports types OrdersPort, OrdersRow from adapters: ../adapters/orders-file.ts",
        },
      ],
      applicable: ["port-beside-its-adapter#adapter-type-imports"],
      inapplicable: [],
    },
    {
      name: "a type name beside a value",
      file: "src/application/place-order.ts",
      source: 'import { type OrdersPort, ORDERS_FILE } from "../adapters/orders-file.ts";\n',
      hits: [
        {
          file: "src/application/place-order.ts",
          check: "port-beside-its-adapter#adapter-type-imports",
          anchor: { line: 1, column: 46 },
          snippet: "application imports types OrdersPort from adapters: ../adapters/orders-file.ts",
        },
      ],
      applicable: ["port-beside-its-adapter#adapter-type-imports"],
      inapplicable: [],
    },
    {
      name: "type imports from two adapter files",
      file: "src/application/place-order.ts",
      source:
        'import type { OrdersPort } from "../adapters/orders-file.ts";\nimport type { CachePort } from "../adapters/orders-cache.ts";\n',
      hits: [
        {
          file: "src/application/place-order.ts",
          check: "port-beside-its-adapter#adapter-type-imports",
          anchor: { line: 1, column: 33 },
          snippet: "application imports types OrdersPort from adapters: ../adapters/orders-file.ts",
        },
        {
          file: "src/application/place-order.ts",
          check: "port-beside-its-adapter#adapter-type-imports",
          anchor: { line: 2, column: 32 },
          snippet: "application imports types CachePort from adapters: ../adapters/orders-cache.ts",
        },
      ],
      applicable: ["port-beside-its-adapter#adapter-type-imports"],
      inapplicable: [],
    },
    {
      name: "a renamed type, by the name the adapter exports",
      file: "src/application/place-order.ts",
      source: 'import type { OrdersPort as Port } from "../adapters/orders-file.ts";\n',
      hits: [
        {
          file: "src/application/place-order.ts",
          check: "port-beside-its-adapter#adapter-type-imports",
          anchor: { line: 1, column: 41 },
          snippet: "application imports types OrdersPort from adapters: ../adapters/orders-file.ts",
        },
      ],
      applicable: ["port-beside-its-adapter#adapter-type-imports"],
      inapplicable: [],
    },
    {
      name: "a value import",
      file: "src/application/place-order.ts",
      source: 'import { ORDERS_FILE } from "../adapters/orders-file.ts";\n',
      hits: [],
      applicable: ["port-beside-its-adapter#adapter-type-imports"],
      inapplicable: [],
    },
    {
      name: "a port in the domain",
      file: "src/application/place-order.ts",
      source: 'import type { OrdersPort } from "../domain/orders-port.ts";\n',
      hits: [],
      applicable: ["port-beside-its-adapter#adapter-type-imports"],
      inapplicable: [],
    },
    {
      name: "an adapter's type in a layer that does not reach the adapters",
      file: "src/domain/order.ts",
      source: 'import type { OrdersPort } from "../adapters/orders-file.ts";\n',
      hits: [],
      applicable: ["port-beside-its-adapter#adapter-type-imports"],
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
        {
          modulePath: "/install/adapter-type-imports.ts",
          bindings: [BINDING],
          check: prepared.value,
        },
      ],
      parse: PARSED.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: { hits, nativeExceptions: [], inapplicable, applicable },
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
    "$name a type taken from an unchecked adapter file imported without its extension",
    ({ generated, hits }) => {
      assert(PARSED.outcome === "ok");
      const filePath = repoPathSchema.parse("src/application/place-order.ts");
      const source = 'import type { OrdersClient } from "../adapters/orders-client";\n';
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
          {
            modulePath: "/install/adapter-type-imports.ts",
            bindings: [BINDING],
            check: prepared.value,
          },
        ],
        parse: PARSED.value,
        escapes: [],
      });

      assert(observed.outcome === "ok");
      expect(observed.value.hits).toHaveLength(hits);
    },
  );

  it("passes a type taken from an adapter file that an outside party generates", () => {
    assert(PARSED.outcome === "ok");
    const filePath = repoPathSchema.parse("src/application/place-order.ts");
    const source = 'import type { OrdersClient } from "../adapters/orders-client.ts";\n';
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
        {
          modulePath: "/install/adapter-type-imports.ts",
          bindings: [BINDING],
          check: prepared.value,
        },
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
        applicable: ["port-beside-its-adapter#adapter-type-imports"],
      },
    });
  });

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
    "finds a type taken from a workspace package whose $name manifest sits in an adapters layer",
    ({ checked, unchecked }) => {
      assert(PARSED.outcome === "ok");
      const filePath = repoPathSchema.parse("src/application/place-order.ts");
      const rootManifest = repoPathSchema.parse("package.json");
      const source = 'import type { OrdersPort } from "@acme/orders-file";\n';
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
          {
            modulePath: "/install/adapter-type-imports.ts",
            bindings: [BINDING],
            check: prepared.value,
          },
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
              check: "port-beside-its-adapter#adapter-type-imports",
              anchor: { line: 1, column: 33 },
              snippet: "application imports types OrdersPort from adapters: @acme/orders-file",
            },
          ],
          nativeExceptions: [],
          inapplicable: [],
          applicable: ["port-beside-its-adapter#adapter-type-imports"],
        },
      });
    },
  );

  it.each([
    { name: "the composition root", file: "src/main/main.ts" },
    { name: "an adapter", file: "src/adapters/orders-cache.ts" },
    { name: "a unit test", file: "src/application/place-order.test.ts" },
    { name: "an integration test", file: "src/application/place-order.integration.test.ts" },
  ] as const)("leaves the imports of $name unjudged", ({ file }) => {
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
      readText: () => ({
        outcome: "ok",
        value: 'import type { OrdersPort } from "../adapters/orders-file.ts";\n',
      }),
    });

    expect(fileCheck).toEqual({ outcome: "ok", value: { kind: "skipped" } });
  });
});
