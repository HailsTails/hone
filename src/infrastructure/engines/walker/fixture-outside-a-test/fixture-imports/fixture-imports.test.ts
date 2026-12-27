import { assert, describe, expect, it, vi } from "vitest";

import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { TestFiles } from "../../../../../domain/settings/test-files.ts";
import { editionSchema } from "../../../../content-files/edition.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import {
  defaultTypeScriptModules,
  type SyntaxTree,
} from "../../runner/toolchain/typescript-parse.ts";
import { check } from "./fixture-imports.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

const BINDING = {
  address: "fixture-outside-a-test#fixture-imports",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/fixture-outside-a-test/fixture-imports",
  settingValues: {},
  settings: { module: "fixture-imports.ts" },
  conventions: ["fixtures"],
} satisfies Omit<CheckBinding, "edition">;

const parseSource = (request: { readonly file: string; readonly source: string }): SyntaxTree =>
  SYNTAX_API.createSourceFile(request.file, request.source, SYNTAX_API.ScriptTarget.Latest, true);

const TEST_FILES: TestFiles = {
  suffixes: ["test"],
  folders: [],
  integrationSuffixes: ["integration"],
};

describe("fixture-imports", () => {
  it.each([
    {
      name: "an import of a file in a declared fixture folder",
      source: 'import { largeOrder } from "./testdata/large-order.ts";\n',
      position: 28,
      snippet: "imports a fixture: ./testdata/large-order.ts",
    },
    {
      name: "an import of a fixture folder through its index file, which the run holds unchecked",
      source: 'import { largeOrder } from "./testdata";\n',
      position: 28,
      snippet: "imports a fixture: ./testdata",
    },
  ] as const)("finds $name", ({ source, position, snippet }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const orderFile = createRepoPath("src/basket/order.ts");
    assert(orderFile.outcome === "ok");
    const fixtureIndex = createRepoPath("src/basket/testdata/index.ts");
    assert(fixtureIndex.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [orderFile.value],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
      fixtures: [{ folders: ["."], names: ["testdata"] }],
      uncheckedFiles: [fixtureIndex.value],
    });
    assert(prepared.outcome === "ok");
    const fileCheck = prepared.value.createFileCheck({
      file: orderFile.value,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(fileCheck.outcome === "ok");
    assert(fileCheck.value.kind === "syntax");
    const sourceFile = parseSource({ file: orderFile.value, source });
    const anchor: Anchor = { line: 1, column: 27 };
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue(anchor);
    const observers = fileCheck.value.createObservers({ sourceFile, createAnchor });
    const [statement] = sourceFile.statements;
    assert(statement !== undefined);
    const { readNode } = observers;
    assert(readNode !== undefined);

    readNode({ node: statement });
    const hits = observers.readHits();

    expect(hits).toEqual([{ check: BINDING.address, anchor, snippet }]);
    expect(createAnchor).toHaveBeenCalledExactlyOnceWith({ position });
  });

  it.each([
    {
      name: "an import of a module beside the fixture folder",
      source: 'import { createOrder } from "./order-reader.ts";\n',
    },
    {
      name: "an import of a folder named like a default fixture folder the settings do not declare",
      source: 'import { largeOrder } from "./fixtures/large-order.ts";\n',
    },
    {
      name: "an outside package import",
      source: 'import { z } from "zod";\n',
    },
  ] as const)("passes $name", ({ source }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const orderFile = createRepoPath("src/basket/order.ts");
    assert(orderFile.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [orderFile.value],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
      fixtures: [{ folders: ["."], names: ["testdata"] }],
    });
    assert(prepared.outcome === "ok");
    const fileCheck = prepared.value.createFileCheck({
      file: orderFile.value,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(fileCheck.outcome === "ok");
    assert(fileCheck.value.kind === "syntax");
    const sourceFile = parseSource({ file: orderFile.value, source });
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

  it.each<{
    readonly name: string;
    readonly source: string;
    readonly tracked: readonly RepoPath[];
    readonly unchecked: readonly RepoPath[];
    readonly texts: Readonly<Record<string, string>>;
    readonly snippet: string;
  }>([
    {
      name: "an import of a fixture the repository leaves untracked, through a paths alias",
      source: 'import { largeOrder } from "@testdata/large-order";\n',
      tracked: [repoPathSchema.parse("tsconfig.json"), repoPathSchema.parse("package.json")],
      unchecked: [],
      texts: {
        "package.json": '{ "name": "@acme/basket" }',
        "tsconfig.json":
          '{ "compilerOptions": { "paths": { "@testdata/*": ["./src/basket/testdata/*"] } } }',
        "src/basket/testdata/large-order.ts": "export const largeOrder = [];\n",
      },
      snippet: "imports a fixture: @testdata/large-order",
    },
    {
      name: "an import of a workspace package kept in a fixture folder",
      source: 'import { largeOrder } from "@acme/order-fixtures";\n',
      tracked: [
        repoPathSchema.parse("pnpm-workspace.yaml"),
        repoPathSchema.parse("src/basket/testdata/package.json"),
      ],
      unchecked: [],
      texts: {
        "pnpm-workspace.yaml": "packages:\n  - src/basket/testdata\n",
        "src/basket/testdata/package.json": '{ "name": "@acme/order-fixtures" }',
      },
      snippet: "imports a fixture: @acme/order-fixtures",
    },
    {
      name: "an import of a workspace package kept in a fixture folder, whose manifest the run holds unchecked",
      source: 'import { largeOrder } from "@acme/order-fixtures";\n',
      tracked: [repoPathSchema.parse("pnpm-workspace.yaml")],
      unchecked: [repoPathSchema.parse("src/basket/testdata/package.json")],
      texts: {
        "pnpm-workspace.yaml": "packages:\n  - src/basket/testdata\n",
        "src/basket/testdata/package.json": '{ "name": "@acme/order-fixtures" }',
      },
      snippet: "imports a fixture: @acme/order-fixtures",
    },
    {
      name: "an import that a package's import condition sends to a fixture",
      source: 'import { largeOrder } from "#order";\n',
      tracked: [repoPathSchema.parse("tsconfig.json"), repoPathSchema.parse("package.json")],
      unchecked: [],
      texts: {
        "package.json":
          '{ "type": "module", "imports": { "#order": { "import": "./src/basket/testdata/large-order.ts", "default": "./src/basket/order-reader.ts" } } }',
        "tsconfig.json":
          '{ "compilerOptions": { "module": "nodenext", "allowImportingTsExtensions": true } }',
        "src/basket/testdata/large-order.ts": "export const largeOrder = [];\n",
        "src/basket/order-reader.ts": "export const largeOrder = [];\n",
      },
      snippet: "imports a fixture: #order",
    },
  ])(
    "finds $name from its second edition, and passes it on its first",
    ({ source, tracked, unchecked, texts, snippet }) => {
      const firstEdition = editionSchema.parse("1");
      const secondEdition = editionSchema.parse("2");
      const orderFile = createRepoPath("src/basket/order.ts");
      assert(orderFile.outcome === "ok");
      const prepared = check.createPreparedCheck({
        bindings: [
          { ...BINDING, address: "team#fixture-imports", edition: firstEdition },
          { ...BINDING, edition: secondEdition },
        ],
        repository: {
          files: [orderFile.value, ...tracked],
          readPresence: () => "present",
          disk: textsDisk({ root: "/repo", texts: { ...texts, "src/basket/order.ts": source } }),
          testFiles: TEST_FILES,
          readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        },
        syntaxApi: SYNTAX_API,
        fixtures: [{ folders: ["."], names: ["testdata"] }],
        uncheckedFiles: unchecked,
      });
      assert(prepared.outcome === "ok");
      const fileCheck = prepared.value.createFileCheck({
        file: orderFile.value,
        readText: () => ({ outcome: "ok", value: source }),
      });
      assert(fileCheck.outcome === "ok");
      assert(fileCheck.value.kind === "syntax");
      const sourceFile = parseSource({ file: orderFile.value, source });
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

  it("passes an alias to an own module that no fixture folder holds on its second edition", () => {
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const orderFile = repoPathSchema.parse("src/basket/order.ts");
    const paths = [
      orderFile,
      repoPathSchema.parse("tsconfig.json"),
      repoPathSchema.parse("src/basket/order-reader.ts"),
    ];
    const source = 'import { createOrder } from "@basket/order-reader";\n';
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: secondEdition.value }],
      repository: {
        files: paths,
        readPresence: () => "present",
        disk: textsDisk({
          root: "/repo",
          texts: {
            "tsconfig.json":
              '{ "compilerOptions": { "paths": { "@basket/*": ["./src/basket/*"] } } }',
            "src/basket/order.ts": source,
            "src/basket/order-reader.ts": "export const createOrder = () => [];\n",
          },
        }),
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
      fixtures: [{ folders: ["."], names: ["testdata"] }],
    });
    assert(prepared.outcome === "ok");
    const fileCheck = prepared.value.createFileCheck({
      file: orderFile,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(fileCheck.outcome === "ok");
    assert(fileCheck.value.kind === "syntax");
    const sourceFile = parseSource({ file: orderFile, source });
    const observers = fileCheck.value.createObservers({
      sourceFile,
      createAnchor: () => ({ line: 1, column: 1 }),
    });
    const [statement] = sourceFile.statements;
    assert(statement !== undefined);
    const { readNode } = observers;
    assert(readNode !== undefined);

    readNode({ node: statement });
    const hits = observers.readHits();

    expect(hits).toEqual([]);
  });

  it("skips a file in a declared fixture folder, as fixtures may import each other", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fixtureFile = createRepoPath("src/basket/testdata/large-order.ts");
    assert(fixtureFile.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
      fixtures: [{ folders: ["."], names: ["testdata"] }],
    });
    assert(prepared.outcome === "ok");

    const fileCheck = prepared.value.createFileCheck({
      file: fixtureFile.value,
      readText: () => ({
        outcome: "ok",
        value: 'import { smallOrder } from "./small-order.ts";\n',
      }),
    });

    expect(fileCheck).toEqual({ outcome: "ok", value: { kind: "skipped" } });
  });
});
