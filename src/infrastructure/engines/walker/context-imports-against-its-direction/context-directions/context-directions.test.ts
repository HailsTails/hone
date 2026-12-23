import { assert, describe, expect, it, vi } from "vitest";

import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { Context } from "../../../../../domain/settings/conventions.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import type { TestFiles } from "../../../../../domain/settings/test-files.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import {
  defaultTypeScriptModules,
  type SyntaxTree,
} from "../../runner/toolchain/typescript-parse.ts";
import { check } from "./context-directions.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

const BINDING = {
  address: "context-imports-against-its-direction#context-directions",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/context-imports-against-its-direction/context-directions",
  settingValues: {},
  settings: { module: "context-directions.ts" },
  conventions: ["contexts"],
} satisfies Omit<CheckBinding, "edition">;

const parseSource = (request: { readonly file: string; readonly source: string }): SyntaxTree =>
  SYNTAX_API.createSourceFile(request.file, request.source, SYNTAX_API.ScriptTarget.Latest, true);

const TEST_FILES: TestFiles = {
  suffixes: ["test"],
  folders: [],
  integrationSuffixes: ["integration"],
};

describe("context-directions", () => {
  it.each([
    {
      name: "an upstream context importing a downstream one",
      file: "src/catalogue/price-list.ts",
      source: 'import { placeOrder } from "../ordering/place-order.ts";\n',
      target: "src/ordering/place-order.ts",
      position: 28,
      snippet: "catalogue imports ordering, which it does not reach: ../ordering/place-order.ts",
    },
    {
      name: "a type-only import of a context it does not reach",
      file: "src/catalogue/price-list.ts",
      source: 'import type { Order } from "../ordering/place-order.ts";\n',
      target: "src/ordering/place-order.ts",
      position: 28,
      snippet: "catalogue imports ordering, which it does not reach: ../ordering/place-order.ts",
    },
    {
      name: "a context importing an earlier sibling its reaches leave out",
      file: "src/billing/invoice.ts",
      source: 'export { placeOrder } from "../ordering/place-order.ts";\n',
      target: "src/ordering/place-order.ts",
      position: 28,
      snippet: "billing imports ordering, which it does not reach: ../ordering/place-order.ts",
    },
  ] as const)("finds $name", ({ file, source, target, position, snippet }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const folders = everyOk({
      entries: ["src/catalogue", "src/ordering", "src/billing"] as const,
      resolve: createRepoPath,
    });
    assert(folders.outcome === "ok");
    const [catalogue, ordering, billing] = folders.value;
    const paths = everyOk({ entries: [file, target] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [filePath, targetPath] = paths.value;
    const contexts: readonly Context[] = [
      { name: "catalogue", folders: [catalogue], reaches: [] },
      { name: "ordering", folders: [ordering], reaches: ["catalogue"] },
      { name: "billing", folders: [billing], reaches: ["catalogue"] },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath, targetPath],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
      contexts,
    });
    assert(prepared.outcome === "ok");
    const fileCheck = prepared.value.createFileCheck({
      file: filePath,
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
    const { readNode } = observers;
    assert(readNode !== undefined);

    readNode({ node: statement });
    const hits = observers.readHits();

    expect(hits).toEqual([{ check: BINDING.address, anchor, snippet }]);
    expect(createAnchor).toHaveBeenCalledExactlyOnceWith({ position });
  });

  it.each([
    {
      name: "an import of an earlier context it reaches",
      file: "src/ordering/place-order.ts",
      source: 'import { readPrices } from "../catalogue/price-list.ts";\n',
      target: "src/catalogue/price-list.ts",
    },
    {
      name: "an import within one context",
      file: "src/ordering/place-order.ts",
      source: 'import { createLine } from "./line.ts";\n',
      target: "src/ordering/line.ts",
    },
    {
      name: "an import of a tracked file in no context",
      file: "src/catalogue/price-list.ts",
      source: 'import { round } from "../shared/round.ts";\n',
      target: "src/shared/round.ts",
    },
  ] as const)("passes $name", ({ file, source, target }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const folders = everyOk({
      entries: ["src/catalogue", "src/ordering"] as const,
      resolve: createRepoPath,
    });
    assert(folders.outcome === "ok");
    const [catalogue, ordering] = folders.value;
    const paths = everyOk({ entries: [file, target] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [filePath, targetPath] = paths.value;
    const contexts: readonly Context[] = [
      { name: "catalogue", folders: [catalogue], reaches: [] },
      { name: "ordering", folders: [ordering], reaches: ["catalogue"] },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath, targetPath],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
      contexts,
    });
    assert(prepared.outcome === "ok");
    const fileCheck = prepared.value.createFileCheck({
      file: filePath,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(fileCheck.outcome === "ok");
    assert(fileCheck.value.kind === "syntax");
    const sourceFile = parseSource({ file, source });
    const observers = fileCheck.value.createObservers({
      sourceFile,
      createAnchor: vi.fn<(request: { readonly position: number }) => Anchor>(),
    });
    const [statement] = sourceFile.statements;
    assert(statement !== undefined);
    const { readNode } = observers;
    assert(readNode !== undefined);

    readNode({ node: statement });
    const hits = observers.readHits();

    expect(hits).toEqual([]);
  });

  it("leaves a file in no context unjudged", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({
      entries: ["src/catalogue", "scripts/seed.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [catalogue, script] = paths.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [script],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
      contexts: [{ name: "catalogue", folders: [catalogue], reaches: [] }],
    });
    assert(prepared.outcome === "ok");

    const fileCheck = prepared.value.createFileCheck({
      file: script,
      readText: () => ({ outcome: "ok", value: 'import { x } from "../src/catalogue/x.ts";\n' }),
    });

    expect(fileCheck).toEqual({ outcome: "ok", value: { kind: "skipped" } });
  });
});
