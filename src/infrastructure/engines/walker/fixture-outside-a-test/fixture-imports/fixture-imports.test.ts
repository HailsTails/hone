import { assert, describe, expect, it, vi } from "vitest";

import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import type { TestFiles } from "../../../../../domain/settings/test-files.ts";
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
    const paths = everyOk({
      entries: ["src/basket/order.ts", "src/basket/testdata/index.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, fixtureIndex] = paths.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [orderFile],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
      fixtures: ["testdata"],
      uncheckedFiles: [fixtureIndex],
    });
    assert(prepared.outcome === "ok");
    const fileCheck = prepared.value.createFileCheck({
      file: orderFile,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(fileCheck.outcome === "ok");
    assert(fileCheck.value.kind === "syntax");
    const sourceFile = parseSource({ file: orderFile, source });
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
      fixtures: ["testdata"],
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
      fixtures: ["testdata"],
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
