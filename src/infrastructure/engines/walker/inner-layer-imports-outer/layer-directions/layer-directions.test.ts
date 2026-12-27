import { assert, describe, expect, it, vi } from "vitest";

import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { GeneratedFiles, Layer } from "../../../../../domain/settings/conventions.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import type { TestFiles } from "../../../../../domain/settings/test-files.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { WalkerRepository } from "../../runner/pieces/walker-piece.ts";
import {
  defaultTypeScriptModules,
  type SyntaxTree,
} from "../../runner/toolchain/typescript-parse.ts";
import { check } from "./layer-directions.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

const BINDING = {
  address: "inner-layer-imports-outer#layer-directions",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/inner-layer-imports-outer/layer-directions",
  settingValues: {},
  settings: { module: "layer-directions.ts" },
  conventions: ["layers"],
} satisfies Omit<CheckBinding, "edition">;

const parseSource = (request: { readonly file: string; readonly source: string }): SyntaxTree =>
  SYNTAX_API.createSourceFile(request.file, request.source, SYNTAX_API.ScriptTarget.Latest, true);

const TEST_FILES: TestFiles = {
  suffixes: ["test"],
  folders: [],
  integrationSuffixes: ["integration"],
};

describe("layer-directions", () => {
  it.each([
    {
      name: "an inner layer importing an outer one",
      file: "src/domain/order.ts",
      source: 'import { readOrders } from "../infrastructure/orders-file.ts";\n',
      target: "src/infrastructure/orders-file.ts",
      position: 28,
      snippet:
        "domain imports infrastructure, which it does not reach: ../infrastructure/orders-file.ts",
    },
    {
      name: "a type-only import of an outer layer",
      file: "src/domain/order.ts",
      source: 'import type { Orders } from "../application/place-order.ts";\n',
      target: "src/application/place-order.ts",
      position: 29,
      snippet: "domain imports application, which it does not reach: ../application/place-order.ts",
    },
    {
      name: "a layer importing an earlier sibling its reaches leave out",
      file: "src/infrastructure/orders-file.ts",
      source: 'export { placeOrder } from "../application/place-order.ts";\n',
      target: "src/application/place-order.ts",
      position: 28,
      snippet:
        "infrastructure imports application, which it does not reach: ../application/place-order.ts",
    },
    {
      name: "an import of an outer layer's folder through its index file",
      file: "src/domain/order.ts",
      source: 'import { readOrders } from "../infrastructure";\n',
      target: "src/infrastructure/index.ts",
      position: 28,
      snippet: "domain imports infrastructure, which it does not reach: ../infrastructure",
    },
    {
      name: "a JavaScript file in an inner layer importing an outer one",
      file: "src/domain/order.js",
      source: 'import { readOrders } from "../infrastructure/orders-file.js";\n',
      target: "src/infrastructure/orders-file.js",
      position: 28,
      snippet:
        "domain imports infrastructure, which it does not reach: ../infrastructure/orders-file.js",
    },
    {
      name: "an import of a tracked file in no layer",
      file: "src/domain/order.ts",
      source: 'import { readOrders } from "../../rules/orders.ts";\n',
      target: "rules/orders.ts",
      position: 28,
      snippet: "domain imports a file in no layer: ../../rules/orders.ts",
    },
  ] as const)("finds $name", ({ file, source, target, position, snippet }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const folders = {
      domain: "src/domain",
      application: "src/application",
      infrastructure: "src/infrastructure",
    };
    assert(areRepoPaths(folders));
    const files = { file, target };
    assert(areRepoPaths(files));
    const layers: readonly Layer[] = [
      { name: "domain", role: "domain", folders: [folders.domain], reaches: [] },
      {
        name: "application",
        role: "application",
        folders: [folders.application],
        reaches: ["domain"],
      },
      {
        name: "infrastructure",
        role: "adapters",
        folders: [folders.infrastructure],
        reaches: ["domain"],
      },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [files.file, files.target],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
      layers,
    });
    assert(prepared.outcome === "ok");
    const fileCheck = prepared.value.createFileCheck({
      file: files.file,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(fileCheck.outcome === "ok");
    assert(fileCheck.value.kind === "syntax");
    const sourceFile = parseSource({ file, source });
    const anchor: Anchor = { line: 1, column: 27 };
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue(anchor);
    const observers = fileCheck.value.createObservers({ sourceFile, createAnchor });
    const [statement] = sourceFile.statements;
    assert(statement !== undefined);
    assert.isDefined(observers.readNode);

    observers.readNode({ node: statement });
    const hits = observers.readHits();

    expect(hits).toEqual([{ check: BINDING.address, anchor, snippet }]);
    expect(createAnchor).toHaveBeenCalledExactlyOnceWith({ position });
  });

  it.each([
    {
      name: "an import of an earlier layer it reaches",
      file: "src/application/place-order.ts",
      source: 'import type { Order } from "../domain/order.ts";\n',
    },
    {
      name: "an import within one layer",
      file: "src/domain/order.ts",
      source: 'import { createLine } from "./line.ts";\n',
    },
    {
      name: "an import of an untracked path in no layer",
      file: "src/domain/order.ts",
      source: 'import { readOrders } from "../../rules/orders.ts";\n',
    },
    {
      name: "an outside package import",
      file: "src/domain/order.ts",
      source: 'import { z } from "zod";\n',
    },
  ] as const)("passes $name", ({ file, source }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const domainFolder = createRepoPath("src/domain");
    const applicationFolder = createRepoPath("src/application");
    const filePath = createRepoPath(file);
    assert(domainFolder.outcome === "ok");
    assert(applicationFolder.outcome === "ok");
    assert(filePath.outcome === "ok");
    const layers: readonly Layer[] = [
      { name: "domain", role: "domain", folders: [domainFolder.value], reaches: [] },
      {
        name: "application",
        role: "application",
        folders: [applicationFolder.value],
        reaches: ["domain"],
      },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
      layers,
    });
    assert(prepared.outcome === "ok");
    const fileCheck = prepared.value.createFileCheck({
      file: filePath.value,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(fileCheck.outcome === "ok");
    assert(fileCheck.value.kind === "syntax");
    const sourceFile = parseSource({ file, source });
    const createAnchor = vi.fn<(request: { readonly position: number }) => Anchor>();
    const observers = fileCheck.value.createObservers({ sourceFile, createAnchor });
    const [statement] = sourceFile.statements;
    assert(statement !== undefined);
    const { readNode } = observers;
    assert(readNode !== undefined);

    readNode({ node: statement });
    const hits = observers.readHits();

    expect(hits).toEqual([]);
  });

  it("skips a file in no layer, and every file when no layers are handed to it", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const domainFolder = createRepoPath("src/domain");
    const script = createRepoPath("scripts/seed.ts");
    const order = createRepoPath("src/domain/order.ts");
    assert(domainFolder.outcome === "ok");
    assert(script.outcome === "ok");
    assert(order.outcome === "ok");
    const repository: WalkerRepository = {
      files: [script.value, order.value],
      readPresence: () => "present",
      disk: textsDisk({ root: "/repo", texts: {} }),
      testFiles: TEST_FILES,
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    };
    const binding = { ...BINDING, edition: firstEdition.value };
    const readText = () => ({ outcome: "ok" as const, value: "" });
    const withLayers = check.createPreparedCheck({
      bindings: [binding],
      repository,
      syntaxApi: SYNTAX_API,
      layers: [{ name: "domain", role: "domain", folders: [domainFolder.value], reaches: [] }],
    });
    const withoutLayers = check.createPreparedCheck({
      bindings: [binding],
      repository,
      syntaxApi: SYNTAX_API,
    });
    assert(withLayers.outcome === "ok");
    assert(withoutLayers.outcome === "ok");

    const unplaced = withLayers.value.createFileCheck({ file: script.value, readText });
    const undeclared = withoutLayers.value.createFileCheck({ file: order.value, readText });

    expect(unplaced).toEqual({ outcome: "ok", value: { kind: "skipped" } });
    expect(undeclared).toEqual({ outcome: "ok", value: { kind: "skipped" } });
  });

  it.each([
    { name: "a file in a layer that is not source", file: "src/domain/notes.md" },
    { name: "a generated file inside a layer's folder", file: "src/domain/dist/order.ts" },
  ] as const)("skips $name", ({ file }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const domainFolder = createRepoPath("src/domain");
    assert(domainFolder.outcome === "ok");
    const filePath = createRepoPath(file);
    assert(filePath.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
      layers: [{ name: "domain", role: "domain", folders: [domainFolder.value], reaches: [] }],
    });
    assert(prepared.outcome === "ok");

    const fileCheck = prepared.value.createFileCheck({
      file: filePath.value,
      readText: () => ({ outcome: "ok", value: 'import "../infrastructure/orders-file.ts";\n' }),
    });

    expect(fileCheck).toEqual({ outcome: "ok", value: { kind: "skipped" } });
  });

  it("finds an import once for each binding of the check", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const folders = { domain: "src/domain", infrastructure: "src/infrastructure" };
    assert(areRepoPaths(folders));
    const order = createRepoPath("src/domain/order.ts");
    assert(order.outcome === "ok");
    const source = 'import "../infrastructure/orders-file.ts";\n';
    const prepared = check.createPreparedCheck({
      bindings: [
        { ...BINDING, edition: firstEdition.value },
        { ...BINDING, address: "team#layer-directions", edition: secondEdition.value },
      ],
      repository: {
        files: [order.value],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
      layers: [
        { name: "domain", role: "domain", folders: [folders.domain], reaches: [] },
        {
          name: "infrastructure",
          role: "adapters",
          folders: [folders.infrastructure],
          reaches: [],
        },
      ],
    });
    assert(prepared.outcome === "ok");
    const fileCheck = prepared.value.createFileCheck({
      file: order.value,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(fileCheck.outcome === "ok");
    assert(fileCheck.value.kind === "syntax");
    const sourceFile = parseSource({ file: "src/domain/order.ts", source });
    const anchor: Anchor = { line: 1, column: 8 };
    const observers = fileCheck.value.createObservers({ sourceFile, createAnchor: () => anchor });
    const [statement] = sourceFile.statements;
    assert(statement !== undefined);
    const { readNode } = observers;
    assert(readNode !== undefined);

    readNode({ node: statement });
    const hits = observers.readHits();

    const snippet =
      "domain imports infrastructure, which it does not reach: ../infrastructure/orders-file.ts";
    expect(hits).toEqual([
      { check: BINDING.address, anchor, snippet },
      { check: "team#layer-directions", anchor, snippet },
    ]);
  });

  it.each<{
    readonly name: string;
    readonly source: string;
    readonly declaredFiles: readonly (
      | "tsconfig.json"
      | "src/infrastructure/orders-file.ts"
      | "src/infrastructure/package.json"
      | "package.json"
    )[];
    readonly texts: Readonly<Record<string, string>>;
    readonly snippet: string;
  }>([
    {
      name: "an alias the governing tsconfig declares",
      source: 'import { readOrders } from "#infrastructure/orders-file.ts";\n',
      declaredFiles: ["tsconfig.json", "src/infrastructure/orders-file.ts"],
      texts: {
        "src/domain/order.ts": 'import { readOrders } from "#infrastructure/orders-file.ts";\n',
        "tsconfig.json":
          '{ "compilerOptions": { "module": "nodenext", "allowImportingTsExtensions": true, "paths": { "#infrastructure/*": ["./src/infrastructure/*"] } } }',
        "src/infrastructure/orders-file.ts": "export const readOrders = 1;\n",
      },
      snippet:
        "domain imports infrastructure, which it does not reach: #infrastructure/orders-file.ts",
    },
    {
      name: "a workspace package whose manifest sits in an outer layer",
      source: 'import { readOrders } from "@acme/orders-file";\n',
      declaredFiles: ["package.json", "src/infrastructure/package.json"],
      texts: {
        "src/domain/order.ts": 'import { readOrders } from "@acme/orders-file";\n',
        "package.json": '{ "workspaces": ["src/*"] }',
        "src/infrastructure/package.json": '{ "name": "@acme/orders-file" }',
      },
      snippet: "domain imports infrastructure, which it does not reach: @acme/orders-file",
    },
  ])(
    "finds $name from its second edition, and passes it on its first",
    ({ source, declaredFiles, texts, snippet }) => {
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const secondEdition = createEdition("2");
      assert(secondEdition.outcome === "ok");
      const paths = {
        domainFolder: "src/domain",
        infrastructureFolder: "src/infrastructure",
        order: "src/domain/order.ts",
      };
      assert(areRepoPaths(paths));
      const { domainFolder, infrastructureFolder, order } = paths;
      const declared = everyOk({ entries: declaredFiles, resolve: createRepoPath });
      assert(declared.outcome === "ok");
      const prepared = check.createPreparedCheck({
        bindings: [
          { ...BINDING, address: "team#layer-directions", edition: firstEdition.value },
          { ...BINDING, edition: secondEdition.value },
        ],
        repository: {
          files: [order, ...declared.value],
          readPresence: () => "present",
          disk: textsDisk({ root: "/repo", texts }),
          testFiles: TEST_FILES,
          readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        },
        syntaxApi: SYNTAX_API,
        layers: [
          { name: "domain", role: "domain", folders: [domainFolder], reaches: [] },
          {
            name: "infrastructure",
            role: "adapters",
            folders: [infrastructureFolder],
            reaches: [],
          },
        ],
      });
      assert(prepared.outcome === "ok");
      const fileCheck = prepared.value.createFileCheck({
        file: order,
        readText: () => ({ outcome: "ok", value: source }),
      });
      assert(fileCheck.outcome === "ok");
      assert(fileCheck.value.kind === "syntax");
      const sourceFile = parseSource({ file: "src/domain/order.ts", source });
      const anchor: Anchor = { line: 1, column: 27 };
      const observers = fileCheck.value.createObservers({ sourceFile, createAnchor: () => anchor });
      const [statement] = sourceFile.statements;
      assert(statement !== undefined);
      const { readNode } = observers;
      assert(readNode !== undefined);

      readNode({ node: statement });
      const hits = observers.readHits();

      expect(hits).toEqual([{ check: BINDING.address, anchor, snippet }]);
    },
  );

  it.each<{
    readonly name: string;
    readonly source: string;
    readonly tracked: readonly (
      | "packages/core/package.json"
      | "packages/core/src/domain/a.ts"
      | "packages/core/src/infra/b.ts"
      | "test/fixtures/app/package.json"
      | "package.json"
      | "packages/app/package.json"
      | "packages/app/tsconfig.json"
    )[];
    readonly unchecked: readonly "pkg/package.json"[];
    readonly texts: Readonly<Record<string, string>>;
    readonly links: Readonly<Record<string, string>>;
    readonly generated: readonly GeneratedFiles[];
    readonly hits: readonly {
      readonly check: string;
      readonly anchor: Anchor;
      readonly snippet: string;
    }[];
  }>([
    {
      name: "passes an import of a linked workspace package's file in a layer the importer reaches",
      source: 'import { a } from "@acme/core/domain/a";\n',
      tracked: [
        "packages/core/package.json",
        "packages/core/src/domain/a.ts",
        "packages/core/src/infra/b.ts",
      ],
      unchecked: [],
      texts: {
        "packages/core/package.json":
          '{ "name": "@acme/core", "exports": { "./*": "./src/*.ts" } }',
        "packages/core/src/domain/a.ts": "export const a = 1;\n",
        "packages/core/src/infra/b.ts": "export const b = 1;\n",
      },
      links: { "packages/app/node_modules/@acme/core": "packages/core" },
      generated: [],
      hits: [],
    },
    {
      name: "finds an import of a linked workspace package's file in a layer the importer does not reach",
      source: 'import { b } from "@acme/core/infra/b";\n',
      tracked: [
        "packages/core/package.json",
        "packages/core/src/domain/a.ts",
        "packages/core/src/infra/b.ts",
      ],
      unchecked: [],
      texts: {
        "packages/core/package.json":
          '{ "name": "@acme/core", "exports": { "./*": "./src/*.ts" } }',
        "packages/core/src/domain/a.ts": "export const a = 1;\n",
        "packages/core/src/infra/b.ts": "export const b = 1;\n",
      },
      links: { "packages/app/node_modules/@acme/core": "packages/core" },
      generated: [],
      hits: [
        {
          check: "inner-layer-imports-outer#layer-directions",
          anchor: { line: 1, column: 18 },
          snippet: "domain imports infra, which it does not reach: @acme/core/infra/b",
        },
      ],
    },
    {
      name: "passes an installed package that a tracked fixture's manifest also names, below the repository's own manifest",
      source: 'import { z } from "zod";\n',
      tracked: ["package.json", "test/fixtures/app/package.json"],
      unchecked: [],
      texts: {
        "package.json": '{ "name": "app" }',
        "test/fixtures/app/package.json": '{ "name": "zod" }',
        "node_modules/zod/package.json": '{ "name": "zod", "types": "./index.d.ts" }',
        "node_modules/zod/index.d.ts": "export declare const z: number;\n",
      },
      links: {},
      generated: [],
      hits: [],
    },
    {
      name: "passes a package nothing resolves that only a fixture's manifest outside the workspace names",
      source: 'import { v } from "vue";\n',
      tracked: ["package.json", "test/fixtures/app/package.json"],
      unchecked: [],
      texts: {
        "package.json": '{ "name": "app", "workspaces": ["packages/*"] }',
        "test/fixtures/app/package.json": '{ "name": "vue" }',
      },
      links: {},
      generated: [],
      hits: [],
    },
    {
      name: "passes an alias to an untracked file a layer the importer reaches holds, below a named manifest",
      source: 'import { c } from "@/domain/gen-out/client";\n',
      tracked: ["packages/app/package.json", "packages/app/tsconfig.json"],
      unchecked: [],
      texts: {
        "packages/app/package.json": '{ "name": "app" }',
        "packages/app/tsconfig.json": '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
        "packages/app/src/domain/gen-out/client.ts": "export const c = 1;\n",
      },
      links: {},
      generated: [],
      hits: [],
    },
    {
      name: "finds an alias to an untracked file a layer the importer does not reach holds, below a named manifest",
      source: 'import { c } from "@/infra/gen-out/client";\n',
      tracked: ["packages/app/package.json", "packages/app/tsconfig.json"],
      unchecked: [],
      texts: {
        "packages/app/package.json": '{ "name": "app" }',
        "packages/app/tsconfig.json": '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
        "packages/app/src/infra/gen-out/client.ts": "export const c = 1;\n",
      },
      links: {},
      generated: [],
      hits: [
        {
          check: "inner-layer-imports-outer#layer-directions",
          anchor: { line: 1, column: 18 },
          snippet: "domain imports infra, which it does not reach: @/infra/gen-out/client",
        },
      ],
    },
    {
      name: "passes an alias to an untracked file a generated entry holds in no layer, below a named manifest",
      source: 'import { c } from "@/gen-out/client";\n',
      tracked: ["packages/app/package.json", "packages/app/tsconfig.json"],
      unchecked: [],
      texts: {
        "packages/app/package.json": '{ "name": "app" }',
        "packages/app/tsconfig.json": '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
        "packages/app/src/gen-out/client.ts": "export const c = 1;\n",
      },
      links: {},
      generated: [{ files: ["packages/app/src/gen-out/**"], outsideParty: "openapi" }],
      hits: [],
    },
    {
      name: "finds an import of an excluded package by its name",
      source: 'import { i } from "@acme/pkg";\n',
      tracked: ["package.json"],
      unchecked: ["pkg/package.json"],
      texts: {
        "package.json": '{ "workspaces": { "packages": ["pkg"] } }',
        "pkg/package.json": '{ "name": "@acme/pkg" }',
      },
      links: {},
      generated: [],
      hits: [
        {
          check: "inner-layer-imports-outer#layer-directions",
          anchor: { line: 1, column: 18 },
          snippet: "domain imports a file in no layer: @acme/pkg",
        },
      ],
    },
  ])(
    "on its second edition, $name",
    ({ source, tracked, unchecked, texts, links, generated, hits: expected }) => {
      const secondEdition = createEdition("2");
      assert(secondEdition.outcome === "ok");
      const folders = {
        appDomain: "packages/app/src/domain",
        coreDomain: "packages/core/src/domain",
        appInfra: "packages/app/src/infra",
        coreInfra: "packages/core/src/infra",
        order: "packages/app/src/domain/order.ts",
      };
      assert(areRepoPaths(folders));
      const { appDomain, coreDomain, appInfra, coreInfra, order } = folders;
      const trackedPaths = everyOk({ entries: tracked, resolve: createRepoPath });
      const uncheckedPaths = everyOk({ entries: unchecked, resolve: createRepoPath });
      assert(trackedPaths.outcome === "ok");
      assert(uncheckedPaths.outcome === "ok");
      const prepared = check.createPreparedCheck({
        bindings: [{ ...BINDING, edition: secondEdition.value }],
        repository: {
          files: [order, ...trackedPaths.value],
          readPresence: () => "present",
          disk: textsDisk({
            root: "/repo",
            texts: { ...texts, "packages/app/src/domain/order.ts": source },
            links,
          }),
          testFiles: TEST_FILES,
          readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        },
        syntaxApi: SYNTAX_API,
        layers: [
          { name: "domain", role: "domain", folders: [appDomain, coreDomain], reaches: [] },
          { name: "infra", role: "adapters", folders: [appInfra, coreInfra], reaches: [] },
        ],
        uncheckedFiles: uncheckedPaths.value,
        generated,
      });
      assert(prepared.outcome === "ok");
      const fileCheck = prepared.value.createFileCheck({
        file: order,
        readText: () => ({ outcome: "ok", value: source }),
      });
      assert(fileCheck.outcome === "ok");
      assert(fileCheck.value.kind === "syntax");
      const sourceFile = parseSource({ file: "packages/app/src/domain/order.ts", source });
      const anchor: Anchor = { line: 1, column: 18 };
      const observers = fileCheck.value.createObservers({ sourceFile, createAnchor: () => anchor });
      const [statement] = sourceFile.statements;
      assert(statement !== undefined);
      assert(observers.readNode !== undefined);

      observers.readNode({ node: statement });
      const hits = observers.readHits();

      expect(hits).toEqual(expected);
    },
  );

  it("passes an import of a generated file in no layer, and skips a generated file in a layer", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const domainFolder = createRepoPath("src/domain");
    assert(domainFolder.outcome === "ok");
    const order = createRepoPath("src/domain/order.ts");
    assert(order.outcome === "ok");
    const client = createRepoPath("src/domain/api/client.ts");
    assert(client.outcome === "ok");
    const api = createRepoPath("generated/api.ts");
    assert(api.outcome === "ok");
    const source = 'import { readOrders } from "../../generated/api.ts";\n';
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [order.value, client.value, api.value],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
      layers: [{ name: "domain", role: "domain", folders: [domainFolder.value], reaches: [] }],
      generated: [{ files: ["generated/**", "src/domain/api/**"], outsideParty: "openapi" }],
    });
    assert(prepared.outcome === "ok");
    const fileCheck = prepared.value.createFileCheck({
      file: order.value,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(fileCheck.outcome === "ok");
    assert(fileCheck.value.kind === "syntax");
    const sourceFile = parseSource({ file: "src/domain/order.ts", source });
    const observers = fileCheck.value.createObservers({ sourceFile, createAnchor: vi.fn() });
    const [statement] = sourceFile.statements;
    assert(statement !== undefined);
    const { readNode } = observers;
    assert(readNode !== undefined);

    readNode({ node: statement });
    const hits = observers.readHits();
    const generatedFile = prepared.value.createFileCheck({
      file: client.value,
      readText: () => ({ outcome: "ok", value: source }),
    });

    expect(hits).toEqual([]);
    expect(generatedFile).toEqual({ outcome: "ok", value: { kind: "skipped" } });
  });

  it("finds an import of a file that exclude leaves out and no layer holds", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const domainFolder = createRepoPath("src/domain");
    assert(domainFolder.outcome === "ok");
    const order = createRepoPath("src/domain/order.ts");
    assert(order.outcome === "ok");
    const proof = createRepoPath("delivery/proof/orders.ts");
    assert(proof.outcome === "ok");
    const source = 'import { readOrders } from "../../delivery/proof/orders.ts";\n';
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [order.value],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
      layers: [{ name: "domain", role: "domain", folders: [domainFolder.value], reaches: [] }],
      uncheckedFiles: [proof.value],
    });
    assert(prepared.outcome === "ok");
    const fileCheck = prepared.value.createFileCheck({
      file: order.value,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(fileCheck.outcome === "ok");
    assert(fileCheck.value.kind === "syntax");
    const sourceFile = parseSource({ file: "src/domain/order.ts", source });
    const anchor: Anchor = { line: 1, column: 27 };
    const observers = fileCheck.value.createObservers({ sourceFile, createAnchor: () => anchor });
    const [statement] = sourceFile.statements;
    assert(statement !== undefined);
    const { readNode } = observers;
    assert(readNode !== undefined);

    readNode({ node: statement });
    const hits = observers.readHits();

    expect(hits).toEqual([
      {
        check: BINDING.address,
        anchor,
        snippet: "domain imports a file in no layer: ../../delivery/proof/orders.ts",
      },
    ]);
  });
});
