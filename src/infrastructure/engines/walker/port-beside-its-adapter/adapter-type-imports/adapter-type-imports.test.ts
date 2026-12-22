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
