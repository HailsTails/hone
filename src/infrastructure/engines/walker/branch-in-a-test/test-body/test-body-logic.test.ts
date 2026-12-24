import { assert, describe, expect, it, vi } from "vitest";

import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { Remedy } from "../../../../../domain/runner/runner-result-types.ts";
import type { TestFiles } from "../../../../../domain/settings/test-files.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { observeWalkerFile } from "../../runner/observe-walker-file.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { WalkerFile, WalkerRepository } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi } from "../../runner/toolchain/typescript-parse.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
  typeScriptPeersNamed,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./test-body-logic.ts";

const EMPTY_DISK = textsDisk({ root: "/repo", texts: {} });
const FILE = "src/logic.test.ts";
const INSTALL_ROOT = `${import.meta.dirname}/../../../../../..`;

const ADDRESS: CheckAddressText = "test-body-forms#all";
const CLAUSE = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  forms: {
    "branching-with-if": ADDRESS,
    "a-try-block": ADDRESS,
    "a-ternary": ADDRESS,
    "a-let": ADDRESS,
    "a-method-that-picks-or-tests-an-element": ADDRESS,
    "a-method-that-computes-a-value": ADDRESS,
    "a-method-that-mutates": ADDRESS,
    "a-short-circuit": ADDRESS,
    "an-optional-chain-after-an-index": ADDRESS,
    "an-optional-chain-on-a-mock-call": ADDRESS,
    "an-optional-chain-on-a-mock-result": ADDRESS,
    "an-optional-chain-on-a-property": ADDRESS,
    "an-optional-call": ADDRESS,
    "a-switch": ADDRESS,
    "serialising-or-parsing-json": ADDRESS,
    "merging-objects": ADDRESS,
    "building-an-object-from-entries": ADDRESS,
    "building-an-array-from-a-length": ADDRESS,
    "a-math-call": ADDRESS,
    "logic-inside-a-function-the-test-passes-on": ADDRESS,
    "an-assertion-straight-after-a-step": ADDRESS,
    "arrange-and-act-in-one-paragraph": ADDRESS,
    "a-step-after-the-first-assertion": ADDRESS,
    "a-call-repeated-with-the-same-arguments": ADDRESS,
    "a-partial-object-match": ADDRESS,
    "a-module-constant-one-test-reads": ADDRESS,
  },
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-27",
  settingValues: {},
  settings: { module: "test-body-logic.ts" },
} satisfies Omit<CheckBinding, "edition">;

const TEST_FILES: TestFiles = {
  suffixes: ["test", "spec"],
  folders: [],
  integrationSuffixes: ["integration"],
};

const REPOSITORY = {
  readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
  disk: EMPTY_DISK,
  testFiles: TEST_FILES,
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
} satisfies Omit<WalkerRepository, "files">;

const BRANCHING_REMEDY: Remedy = {
  fix: "The test branches because the unit can return more than one shape. Give each outcome its own test or make the return type express the one outcome callers can rely on.",
  form: "branching-with-if",
};

const TRY_BLOCK_REMEDY: Remedy = {
  fix: "Catching inside the test can let it pass when no error occurs. Assert the failure the unit returns. Where an adapter's caller relies on a throw, assert the throw.",
  form: "a-try-block",
};

const COMPUTING_METHOD_REMEDY: Remedy = {
  fix: "Computing the expectation can repeat the mistake in the implementation. Write the expected value out.",
  form: "a-method-that-computes-a-value",
};

describe("the TypeScript line", () => {
  it("loads TypeScript 6 from the development install", async () => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });

    assert(loaded.outcome === "ok");
    expect(loaded.value.syntaxApi.version).toMatch(/^6\./);
  });
});

describe("CD-27 existing whole-test-file logic observations", () => {
  it.each([
    { name: "a test file", fileName: "src/logic.test.ts" },
    { name: "a production file", fileName: "src/logic.ts" },
  ])("prepares $name it is handed without reading it", async ({ fileName }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const file = repoPathSchema.parse(fileName);
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [file] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi.fn<WalkerFile["readText"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "file-unreadable", file, detail: "unexpected read" },
    });

    const selection = prepared.value.createFileCheck({ file, readText });

    expect(selection).toEqual({
      outcome: "ok",
      value: { kind: "syntax", createObservers: expect.any(Function) },
    });
    expect(readText).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: "an if statement",
      source: "if(x)f();\n",
      snippet: "if(x)f(); ",
      remedy: BRANCHING_REMEDY,
    },
    {
      name: "a try block",
      source: "try{}catch(e){}\n",
      snippet: "try{}catch(e){} ",
      remedy: TRY_BLOCK_REMEDY,
    },
  ])("emits $remedy.form for $name", async ({ source, snippet, remedy }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selection = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selection.outcome === "ok");
    assert(selection.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 1, column: 0 });
    const observers = selection.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);

    readNode({ node: tree.getChildAt(0, tree).getChildAt(0, tree) });

    const findings = observers.readHits();

    expect(findings).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet,
        remedy,
      },
    ]);
    expect(createAnchor.mock.calls).toEqual([[{ position: 0 }]]);
  });

  it.each([
    {
      name: "a ternary",
      source: "x?y:z;\n",
      snippet: "x?y:z; ",
      remedy: {
        fix: "The test chooses between values at runtime. State the expected value for each case so the assertion cannot adapt to the result.",
        form: "a-ternary",
      },
    },
    {
      name: "a module-level computing call",
      source: "r.map(f);\r\n",
      snippet: "r.map(f); ",
      remedy: COMPUTING_METHOD_REMEDY,
    },
    {
      name: "a module-level mutating call",
      source: "r.push(1);\r\n",
      snippet: "r.push(1); ",
      remedy: {
        fix: "Mutating the expected collection obscures its final state. State the finished collection so the reader can see what should be returned.",
        form: "a-method-that-mutates",
      },
    },
  ])("emits $remedy.form for $name", async ({ source, snippet, remedy }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selection = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selection.outcome === "ok");
    assert(selection.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 1, column: 0 });
    const observers = selection.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);

    readNode({ node: tree.getChildAt(0, tree).getChildAt(0, tree).getChildAt(0, tree) });

    const findings = observers.readHits();

    expect(findings).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet,
        remedy,
      },
    ]);
    expect(createAnchor.mock.calls).toEqual([[{ position: 0 }]]);
  });

  it("emits observations in encounter order", async () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = "if(x)f();\ntry{}catch(e){}\n";
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selection = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selection.outcome === "ok");
    assert(selection.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 1, column: 0 });
    const observers = selection.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const statements = tree.getChildAt(0, tree);
    createAnchor
      .mockReturnValueOnce({ line: 1, column: 0 })
      .mockReturnValueOnce({ line: 2, column: 0 });

    readNode({ node: statements.getChildAt(0, tree) });
    readNode({ node: statements.getChildAt(1, tree) });

    const findings = observers.readHits();

    expect(findings).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "if(x)f(); try{}catch(e){} ",
        remedy: BRANCHING_REMEDY,
      },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet: "try{}catch(e){} ",
        remedy: TRY_BLOCK_REMEDY,
      },
    ]);
    expect(createAnchor.mock.calls).toEqual([[{ position: 0 }], [{ position: 10 }]]);
  });

  it("emits one finding for a multi-binding let statement", async () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = "let a,b;\n";
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selection = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selection.outcome === "ok");
    assert(selection.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 1, column: 0 });
    const observers = selection.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const letStatement = tree.getChildAt(0, tree).getChildAt(0, tree);
    assert(syntaxApi.isVariableStatement(letStatement));
    const firstBinding = letStatement.declarationList.declarations[0];
    const secondBinding = letStatement.declarationList.declarations[1];
    assert(firstBinding !== undefined);
    assert(secondBinding !== undefined);

    readNode({ node: letStatement });
    readNode({ node: letStatement.declarationList });
    readNode({ node: firstBinding });
    readNode({ node: secondBinding });

    const findings = observers.readHits();

    expect(findings).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "let a,b; ",
        remedy: {
          fix: "A reassigned local makes the test depend on hidden state. Keep the expected values fixed and assert the interaction you need to observe.",
          form: "a-let",
        },
      },
    ]);
  });

  it("emits a logic form and a step form for one statement", async () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = { ...CLAUSE, edition: firstEdition.value };
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [binding],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: loaded.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: {
        file: filePath.value,
        readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({
          outcome: "ok",
          value:
            'it("totals", () => {\n  let lines = [2];\n  const sum = total(lines);\n\n  expect(sum).toBe(2);\n});\n',
        }),
      },
      pieces: [{ modulePath: CLAUSE.pieceRoot, bindings: [binding], check: prepared.value }],
      parse: loaded.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [
          {
            file: FILE,
            check: ADDRESS,
            anchor: { line: 2, column: 2 },
            snippet: "let lines = [2];   const sum = total(lines);    expect(sum).toBe(2); }); ",
            remedy: {
              fix: "A reassigned local makes the test depend on hidden state. Keep the expected values fixed and assert the interaction you need to observe.",
              form: "a-let",
            },
          },
          {
            file: FILE,
            check: ADDRESS,
            anchor: { line: 2, column: 2 },
            snippet: "let lines = [2];   const sum = total(lines);    expect(sum).toBe(2); }); ",
            remedy: {
              fix: "Arrange and act read as one step. Put a blank line between the input the test writes out and the act that uses it.",
              form: "arrange-and-act-in-one-paragraph",
            },
          },
        ],
        nativeExceptions: [],
        applicable: [ADDRESS],
        inapplicable: [],
      },
    });
  });

  it("emits the form for a value the test builds twice", async () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = { ...CLAUSE, edition: firstEdition.value };
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [binding],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: loaded.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: {
        file: filePath.value,
        readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({
          outcome: "ok",
          value:
            'it("joins", () => {\n  const joined = join(createPath("a"), createPath("a"));\n\n  expect(joined).toBe("aa");\n});\n',
        }),
      },
      pieces: [{ modulePath: CLAUSE.pieceRoot, bindings: [binding], check: prepared.value }],
      parse: loaded.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [
          {
            file: FILE,
            check: ADDRESS,
            anchor: { line: 2, column: 39 },
            snippet: 'createPath("a"));    expect(joined).toBe("aa"); }); ',
            remedy: {
              fix: "The test builds a value it already built, so a reader cannot tell whether the two are meant to be one value. Build it once, bind it to a name and pass that name.",
              form: "a-call-repeated-with-the-same-arguments",
            },
          },
        ],
        nativeExceptions: [],
        applicable: [ADDRESS],
        inapplicable: [],
      },
    });
  });

  it("emits the form for a partial object match", async () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = { ...CLAUSE, edition: firstEdition.value };
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [binding],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: loaded.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: {
        file: filePath.value,
        readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({
          outcome: "ok",
          value: "expect(order).toMatchObject({ total: 5 });\n",
        }),
      },
      pieces: [{ modulePath: CLAUSE.pieceRoot, bindings: [binding], check: prepared.value }],
      parse: loaded.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [
          {
            file: FILE,
            check: ADDRESS,
            anchor: { line: 1, column: 0 },
            snippet: "expect(order).toMatchObject({ total: 5 }); ",
            remedy: {
              fix: "A partial match passes when the unit gives back more than it should. Assert the whole value with toEqual, binding what only the run knows. For a negated match, assert the whole expected value when it is known, or the forbidden property directly.",
              form: "a-partial-object-match",
            },
          },
        ],
        nativeExceptions: [],
        applicable: [ADDRESS],
        inapplicable: [],
      },
    });
  });

  it("emits the form for a module constant one test reads", async () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = { ...CLAUSE, edition: firstEdition.value };
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [binding],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: loaded.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: {
        file: filePath.value,
        readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({
          outcome: "ok",
          value: 'const LINES = [2, 3];\nit("totals", () => {\n  const sum = total(LINES);\n});\n',
        }),
      },
      pieces: [{ modulePath: CLAUSE.pieceRoot, bindings: [binding], check: prepared.value }],
      parse: loaded.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [
          {
            file: FILE,
            check: ADDRESS,
            anchor: { line: 1, column: 6 },
            snippet: 'LINES = [2, 3]; it("totals", () => {   const sum = total(LINES); }); ',
            remedy: {
              fix: "Only one test reads this module constant, so that test's input sits away from it. Write the value in the test that reads it, and keep module constants for values several tests share.",
              form: "a-module-constant-one-test-reads",
            },
          },
        ],
        nativeExceptions: [],
        applicable: [ADDRESS],
        inapplicable: [],
      },
    });
  });

  it("never looks for a module constant one test reads when no binding asks for that form", async () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = {
      ...CLAUSE,
      forms: { "branching-with-if": ADDRESS },
      edition: firstEdition.value,
    };
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const getModifiers = vi.fn<SyntaxApi["getModifiers"]>();
    const prepared = check.createPreparedCheck({
      bindings: [binding],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: { ...loaded.value.syntaxApi, getModifiers },
    });
    assert(prepared.outcome === "ok");

    observeWalkerFile({
      file: {
        file: filePath.value,
        readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({
          outcome: "ok",
          value: 'const LINES = [2, 3];\nit("totals", () => {\n  const sum = total(LINES);\n});\n',
        }),
      },
      pieces: [{ modulePath: CLAUSE.pieceRoot, bindings: [binding], check: prepared.value }],
      parse: loaded.value,
      escapes: [],
    });

    expect(getModifiers.mock.calls).toEqual([]);
  });

  it("reports nothing at the end of the run", async () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [file.value] },
      syntaxApi: loaded.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const ended = prepared.value.readHits();

    expect(ended).toEqual({ outcome: "ok", value: [] });
  });

  it("retains a picking call inside a nested callback without a callback gate", async () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = "it('',()=>s.filter(f));\r\n";
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selection = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selection.outcome === "ok");
    assert(selection.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 1, column: 0 });
    const observers = selection.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const testCall = tree.getChildAt(0, tree).getChildAt(0, tree).getChildAt(0, tree);
    assert(syntaxApi.isCallExpression(testCall));
    const callback = testCall.arguments[1];
    assert(callback !== undefined);
    assert(syntaxApi.isArrowFunction(callback));
    createAnchor.mockReturnValueOnce({ line: 1, column: 10 });

    readNode({ node: testCall });
    readNode({ node: callback });
    readNode({ node: callback.body });

    const findings = observers.readHits();

    expect(findings).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 10 },
        snippet: "s.filter(f)); ",
        remedy: {
          fix: "Selecting an element can discard data the caller should see. Assert the whole returned collection.",
          form: "a-method-that-picks-or-tests-an-element",
        },
      },
    ]);
    expect(createAnchor.mock.calls).toEqual([[{ position: 10 }]]);
  });

  it("keeps exactly eighty source characters whole without collapsing whitespace", async () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const source =
      "r.map(f);\nabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqr";
    const selection = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selection.outcome === "ok");
    assert(selection.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 1, column: 0 });
    const observers = selection.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);

    readNode({
      node: tree.getChildAt(0, tree).getChildAt(0, tree).getChildAt(0, tree),
    });

    const findings = observers.readHits();

    expect(findings).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "r.map(f); abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqr",
        remedy: COMPUTING_METHOD_REMEDY,
      },
    ]);
    expect(createAnchor).toHaveBeenCalledExactlyOnceWith({ position: 0 });
  });

  it("preserves the declaration-list gaps without duplicating double-with-a-body, module-or-global-patched or throw-or-catch-in-a-test", async () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const source = "const a=1;\nvar b=2;\nfor(let i=0;i<1;i++){}\n";
    const selection = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selection.outcome === "ok");
    assert(selection.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 1, column: 0 });
    const observers = selection.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const statements = tree.getChildAt(0, tree);
    const forStatement = statements.getChildAt(2, tree);
    assert(syntaxApi.isForStatement(forStatement));
    assert(forStatement.initializer !== undefined);

    readNode({ node: statements.getChildAt(0, tree) });
    readNode({ node: statements.getChildAt(1, tree) });
    readNode({ node: forStatement });
    readNode({ node: forStatement.initializer });

    const findings = observers.readHits();

    expect(findings).toEqual([]);
    expect(createAnchor).not.toHaveBeenCalled();
  });

  it("preserves the computed and alias gaps without duplicating double-with-a-body, module-or-global-patched or throw-or-catch-in-a-test", async () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const source =
      "r['map'](f);\nmap(f);\nr.custom();\nvi.fn(()=>1);\nm.mockImplementation(()=>1);\nvi.mock('module');\nthrow failure;\n";
    const selection = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selection.outcome === "ok");
    assert(selection.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 1, column: 0 });
    const observers = selection.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const statements = tree.getChildAt(0, tree);

    readNode({ node: statements.getChildAt(0, tree).getChildAt(0, tree) });
    readNode({ node: statements.getChildAt(1, tree).getChildAt(0, tree) });
    readNode({ node: statements.getChildAt(2, tree).getChildAt(0, tree) });
    readNode({ node: statements.getChildAt(3, tree).getChildAt(0, tree) });
    readNode({ node: statements.getChildAt(4, tree).getChildAt(0, tree) });
    readNode({ node: statements.getChildAt(5, tree).getChildAt(0, tree) });
    readNode({ node: statements.getChildAt(6, tree) });

    const findings = observers.readHits();

    expect(findings).toEqual([]);
    expect(createAnchor).not.toHaveBeenCalled();
  });

  it("preserves the conditional-type gap without duplicating double-with-a-body, module-or-global-patched or throw-or-catch-in-a-test", async () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const source = "type Flag = X extends Y ? A : B;\n";
    const selection = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selection.outcome === "ok");
    assert(selection.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 1, column: 0 });
    const observers = selection.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const statements = tree.getChildAt(0, tree);
    const typeDeclaration = statements.getChildAt(0, tree);
    assert(syntaxApi.isTypeAliasDeclaration(typeDeclaration));

    readNode({ node: typeDeclaration.type });

    const findings = observers.readHits();

    expect(findings).toEqual([]);
    expect(createAnchor).not.toHaveBeenCalled();
  });
});

const SECOND_EDITION_EXPRESSIONS = [
  {
    name: "nullish coalescing",
    source: "a ?? b;",
    remedy: {
      fix: "Short-circuiting lets the test skip a case when the unit returns an optional or falsy value. Make required output explicit in the unit's type or test each outcome separately.",
      form: "a-short-circuit",
    },
  },
  {
    name: "logical or",
    source: "a || b;",
    remedy: {
      fix: "Short-circuiting lets the test skip a case when the unit returns an optional or falsy value. Make required output explicit in the unit's type or test each outcome separately.",
      form: "a-short-circuit",
    },
  },
  {
    name: "logical and",
    source: "a && b;",
    remedy: {
      fix: "Short-circuiting lets the test skip a case when the unit returns an optional or falsy value. Make required output explicit in the unit's type or test each outcome separately.",
      form: "a-short-circuit",
    },
  },
  {
    name: "nullish assignment",
    source: "a ??= b;",
    remedy: {
      fix: "Short-circuiting lets the test skip a case when the unit returns an optional or falsy value. Make required output explicit in the unit's type or test each outcome separately.",
      form: "a-short-circuit",
    },
  },
  {
    name: "logical or assignment",
    source: "a ||= b;",
    remedy: {
      fix: "Short-circuiting lets the test skip a case when the unit returns an optional or falsy value. Make required output explicit in the unit's type or test each outcome separately.",
      form: "a-short-circuit",
    },
  },
  {
    name: "logical and assignment",
    source: "a &&= b;",
    remedy: {
      fix: "Short-circuiting lets the test skip a case when the unit returns an optional or falsy value. Make required output explicit in the unit's type or test each outcome separately.",
      form: "a-short-circuit",
    },
  },
  {
    name: "optional property access",
    source: "a?.b;",
    remedy: {
      fix: "The returned object can omit a property the caller needs. Make that property required in the unit's return type or test its absence as a separate outcome.",
      form: "an-optional-chain-on-a-property",
    },
  },
  {
    name: "optional element access",
    source: "a?.[0];",
    remedy: {
      fix: "The returned object can omit a property the caller needs. Make that property required in the unit's return type or test its absence as a separate outcome.",
      form: "an-optional-chain-on-a-property",
    },
  },
  {
    name: "optional call",
    source: "f?.(1);",
    remedy: {
      fix: "The unit's output makes the function optional, so callers cannot count on being able to call it. Make the function required in the return type or test the absent case separately.",
      form: "an-optional-call",
    },
  },
  {
    name: "JSON.stringify",
    source: "JSON.stringify(value);",
    remedy: {
      fix: "Serializing or parsing inside the test can obscure the returned structure. Assert the object the caller needs and leave its wire format to the boundary adapter.",
      form: "serialising-or-parsing-json",
    },
  },
  {
    name: "JSON.parse",
    source: "JSON.parse(text);",
    remedy: {
      fix: "Serializing or parsing inside the test can obscure the returned structure. Assert the object the caller needs and leave its wire format to the boundary adapter.",
      form: "serialising-or-parsing-json",
    },
  },
  {
    name: "Object.assign",
    source: "Object.assign(target, source);",
    remedy: {
      fix: "Building the expected object by mutation obscures its final shape. Write the whole expected object out, every field the unit returns included.",
      form: "merging-objects",
    },
  },
  {
    name: "Object.fromEntries",
    source: "Object.fromEntries(pairs);",
    remedy: {
      fix: "Building the expected object from entries hides the shape the assertion promises. Write the whole object out.",
      form: "building-an-object-from-entries",
    },
  },
  {
    name: "Array.from",
    source: "Array.from(items);",
    remedy: {
      fix: "Generating the expected array hides the sequence being asserted. Write the array out.",
      form: "building-an-array-from-a-length",
    },
  },
  {
    name: "a Math method",
    source: "Math.max(a, b);",
    remedy: {
      fix: "Calculating the expected number can reproduce the implementation's error. State the expected number directly.",
      form: "a-math-call",
    },
  },
];

describe("CD-27 second-edition logic observations", () => {
  it.each(SECOND_EDITION_EXPRESSIONS)(
    "flags $name under the second edition with the $remedy.form fix",
    async ({ source, remedy }) => {
      const filePath = createRepoPath(FILE);
      assert(filePath.outcome === "ok");
      const secondEdition = createEdition("2");
      assert(secondEdition.outcome === "ok");
      const loaded = await loadParsePort({
        peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
      });
      assert(loaded.outcome === "ok");
      const { syntaxApi } = loaded.value;
      const prepared = check.createPreparedCheck({
        bindings: [{ ...CLAUSE, edition: secondEdition.value }],
        repository: { ...REPOSITORY, files: [filePath.value] },
        syntaxApi,
      });
      assert(prepared.outcome === "ok");
      const selection = prepared.value.createFileCheck({
        file: filePath.value,
        readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({ outcome: "ok", value: source }),
      });
      assert(selection.outcome === "ok");
      assert(selection.value.kind === "syntax");
      const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
      const createAnchor = vi
        .fn<(request: { readonly position: number }) => Anchor>()
        .mockReturnValue({ line: 1, column: 0 });
      const observers = selection.value.createObservers({ sourceFile: tree, createAnchor });
      const { readNode } = observers;
      assert.isDefined(readNode);
      const expression = tree.getChildAt(0, tree).getChildAt(0, tree).getChildAt(0, tree);

      readNode({ node: expression });

      const findings = observers.readHits();

      expect(findings).toEqual([
        {
          check: ADDRESS,
          anchor: { line: 1, column: 0 },
          snippet: source,
          remedy,
        },
      ]);
      expect(createAnchor).toHaveBeenCalledExactlyOnceWith({ position: 0 });
    },
  );

  it.each(SECOND_EDITION_EXPRESSIONS)(
    "keeps $name unflagged under the first edition",
    async ({ source }) => {
      const filePath = createRepoPath(FILE);
      assert(filePath.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const loaded = await loadParsePort({
        peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
      });
      assert(loaded.outcome === "ok");
      const { syntaxApi } = loaded.value;
      const prepared = check.createPreparedCheck({
        bindings: [{ ...CLAUSE, edition: firstEdition.value }],
        repository: { ...REPOSITORY, files: [filePath.value] },
        syntaxApi,
      });
      assert(prepared.outcome === "ok");
      const selection = prepared.value.createFileCheck({
        file: filePath.value,
        readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({ outcome: "ok", value: source }),
      });
      assert(selection.outcome === "ok");
      assert(selection.value.kind === "syntax");
      const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
      const createAnchor = vi
        .fn<(request: { readonly position: number }) => Anchor>()
        .mockReturnValue({ line: 1, column: 0 });
      const observers = selection.value.createObservers({ sourceFile: tree, createAnchor });
      const { readNode } = observers;
      assert.isDefined(readNode);
      const expression = tree.getChildAt(0, tree).getChildAt(0, tree).getChildAt(0, tree);

      readNode({ node: expression });

      const findings = observers.readHits();

      expect(findings).toEqual([]);
    },
  );

  it("flags a switch statement under the second edition", async () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: secondEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const source = "switch (x) {}";
    const selection = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selection.outcome === "ok");
    assert(selection.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 1, column: 0 });
    const observers = selection.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);

    readNode({ node: tree.getChildAt(0, tree).getChildAt(0, tree) });

    const findings = observers.readHits();

    expect(findings).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "switch (x) {}",
        remedy: {
          fix: "The test branches on a value and can omit assertions for unexpected cases. State the expected outcome for each case separately.",
          form: "a-switch",
        },
      },
    ]);
  });

  it("keeps a switch statement unflagged under the first edition", async () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const source = "switch (x) {}";
    const selection = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selection.outcome === "ok");
    assert(selection.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 1, column: 0 });
    const observers = selection.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);

    readNode({ node: tree.getChildAt(0, tree).getChildAt(0, tree) });

    const findings = observers.readHits();

    expect(findings).toEqual([]);
  });

  it("keeps flagging first-edition logic under the second edition", async () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: secondEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const source = "r.map(f);";
    const selection = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selection.outcome === "ok");
    assert(selection.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 1, column: 0 });
    const observers = selection.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const expression = tree.getChildAt(0, tree).getChildAt(0, tree).getChildAt(0, tree);

    readNode({ node: expression });

    const findings = observers.readHits();

    expect(findings).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "r.map(f);",
        remedy: COMPUTING_METHOD_REMEDY,
      },
    ]);
  });

  it("attributes a second-edition hit only to the bindings running the second edition", async () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const secondEditionClause: CheckBinding = { ...CLAUSE, edition: secondEdition.value };
    const teamAddress: CheckAddressText = "branch-in-a-test#test-body";
    const teamSecondEditionClause: CheckBinding = {
      ...secondEditionClause,
      address: teamAddress,
      forms: { "a-short-circuit": teamAddress },
    };
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }, teamSecondEditionClause],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const source = "a ?? b;";
    const selection = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selection.outcome === "ok");
    assert(selection.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 1, column: 0 });
    const observers = selection.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const expression = tree.getChildAt(0, tree).getChildAt(0, tree).getChildAt(0, tree);

    readNode({ node: expression });

    const findings = observers.readHits();

    expect(findings).toEqual([
      {
        check: teamAddress,
        anchor: { line: 1, column: 0 },
        snippet: "a ?? b;",
        remedy: {
          fix: "Short-circuiting lets the test skip a case when the unit returns an optional or falsy value. Make required output explicit in the unit's type or test each outcome separately.",
          form: "a-short-circuit",
        },
      },
    ]);
  });

  it.each([
    { name: "a literal index", source: "calls[0];" },
    { name: "a computed key", source: "files[path];" },
    { name: "a computed call by a banned name", source: "r['map'](f);" },
    { name: "a free call", source: "map(f);" },
    { name: "a namespace method off the denylist", source: "Promise.resolve(1);" },
    { name: "an unknown method on a denylisted namespace", source: "JSON.rawJSON(text);" },
    { name: "a mocking factory", source: "vi.fn();" },
    { name: "an asymmetric matcher", source: "expect.stringContaining('x');" },
    { name: "arithmetic", source: "a + b;" },
    { name: "a comparison", source: "a === b;" },
  ])("keeps $name unflagged under the second edition", async ({ source }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: secondEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selection = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selection.outcome === "ok");
    assert(selection.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 1, column: 0 });
    const observers = selection.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const expression = tree.getChildAt(0, tree).getChildAt(0, tree).getChildAt(0, tree);

    readNode({ node: expression });

    const findings = observers.readHits();

    expect(findings).toEqual([]);
  });
});

describe("own API imported through a package of the repository", () => {
  it("names no form for a port imported from a package the repository holds", async () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const packageManifest = createRepoPath("package.json");
    assert(packageManifest.outcome === "ok");
    const pathsPackageManifest = createRepoPath("packages/paths/package.json");
    assert(pathsPackageManifest.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const source = 'import { paths } from "@app/paths";\npaths.join({ segments: ["a"] });';
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [packageManifest.value, pathsPackageManifest.value, filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: textsDisk({
          root: "/repo",
          texts: {
            "package.json": '{ "name": "app" }',
            "packages/paths/package.json": '{ "name": "@app/paths" }',
          },
        }),
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selection = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selection.outcome === "ok");
    assert(selection.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 1, column: 0 });
    const observers = selection.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const call = tree.statements[1];
    assert.isDefined(call);
    assert(syntaxApi.isExpressionStatement(call));
    createAnchor.mockReturnValue({ line: 2, column: 0 });

    readNode({ node: call.expression });

    const findings = observers.readHits();

    expect(findings).toEqual([]);
  });

  it("names no form for a port imported through a subpath import", async () => {
    const packageManifest = createRepoPath("package.json");
    assert(packageManifest.outcome === "ok");
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const source = 'import { paths } from "#src/paths";\npaths.join({ segments: ["a"] });';
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [packageManifest.value, filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: textsDisk({ root: "/repo", texts: { "package.json": '{ "name": "app" }' } }),
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selection = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selection.outcome === "ok");
    assert(selection.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 1, column: 0 });
    const observers = selection.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const call = tree.statements[1];
    assert.isDefined(call);
    assert(syntaxApi.isExpressionStatement(call));
    createAnchor.mockReturnValue({ line: 2, column: 0 });

    readNode({ node: call.expression });

    const findings = observers.readHits();

    expect(findings).toEqual([]);
  });

  it("allows a receiver imported through a tsconfig paths alias into the repository and flags one into node_modules", async () => {
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const srcPaths = createRepoPath("src/paths.ts");
    assert(srcPaths.outcome === "ok");
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const clause: CheckBinding = { ...CLAUSE, edition: firstEdition.value };
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const source = `import { paths } from "@/paths";
import { kit } from "vendor/paths";
it("own", () => { paths.join({ segments: ["own"] }); });
it("vendor", () => { kit.join({ segments: ["vendor"] }); });`;
    const disk = textsDisk({
      root: "/repo",
      texts: {
        "tsconfig.json":
          '{ "compilerOptions": { "paths": { "@/*": ["./src/*"], "vendor/*": ["./node_modules/vendor/*"] } } }',
        "src/paths.ts": "",
        "node_modules/vendor/paths.ts": "",
      },
    });
    const prepared = check.createPreparedCheck({
      bindings: [clause],
      repository: {
        ...REPOSITORY,
        files: [tsconfigPath.value, srcPaths.value, filePath.value],
        disk,
      },
      syntaxApi: {
        ...loaded.value.syntaxApi,
        sys: {
          ...loaded.value.syntaxApi.sys,
          readDirectory: vi.fn<SyntaxApi["sys"]["readDirectory"]>().mockReturnValue([]),
        },
      },
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: {
        file: filePath.value,
        readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({ outcome: "ok", value: source }),
      },
      pieces: [{ modulePath: clause.pieceRoot, bindings: [clause], check: prepared.value }],
      parse: loaded.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [
          {
            file: FILE,
            check: ADDRESS,
            anchor: { line: 4, column: 21 },
            snippet: 'kit.join({ segments: ["vendor"] }); });',
            remedy: COMPUTING_METHOD_REMEDY,
          },
        ],
        nativeExceptions: [],
        applicable: [ADDRESS],
        inapplicable: [],
      },
    });
  });

  it("flags the package receiver while allowing its name on a test-local port and parameter", async () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const packageManifest = createRepoPath("package.json");
    assert(packageManifest.outcome === "ok");
    const pathsPackageManifest = createRepoPath("packages/paths/package.json");
    assert(pathsPackageManifest.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const clause: CheckBinding = { ...CLAUSE, edition: firstEdition.value };
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const source = `import { paths } from "path-kit";
it("local port", () => {
  const paths = makePaths();
  paths.join({ segments: ["local"] });
});
it("supplied port", (paths) => {
  paths.join({ segments: ["parameter"] });
});
it("package receiver", () => {
  paths.join({ segments: ["package"] });
});`;
    const prepared = check.createPreparedCheck({
      bindings: [clause],
      repository: {
        files: [packageManifest.value, pathsPackageManifest.value, filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: textsDisk({
          root: "/repo",
          texts: {
            "package.json": '{ "name": "app" }',
            "packages/paths/package.json": '{ "name": "@app/paths" }',
          },
        }),
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: {
        file: filePath.value,
        readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({ outcome: "ok", value: source }),
      },
      pieces: [{ modulePath: clause.pieceRoot, bindings: [clause], check: prepared.value }],
      parse: loaded.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [
          {
            file: FILE,
            check: ADDRESS,
            anchor: { line: 10, column: 2 },
            snippet: 'paths.join({ segments: ["package"] }); });',
            remedy: COMPUTING_METHOD_REMEDY,
          },
        ],
        nativeExceptions: [],
        applicable: [ADDRESS],
        inapplicable: [],
      },
    });
  });
});

const TEMPLATE_ADDRESS: CheckAddressText = "computed-value-in-a-test#test-body";

type FlaggedTemplateRow = {
  readonly edition: WrittenEdition;
  readonly name: string;
  readonly source: string;
  readonly line: number;
  readonly column: number;
  readonly snippet: string;
};

type AllowedTemplateRow = { readonly name: string; readonly source: string };

describe("an expected value built from a template", () => {
  it.each<FlaggedTemplateRow>([
    {
      edition: "3",
      name: "a template given to a matcher",
      source: "expect(line).toBe(`${MARKER} ${count}`);",
      line: 1,
      column: 18,
      snippet: "`${MARKER} ${count}`);",
    },
    {
      edition: "3",
      name: "a template nested in an expected object",
      source: "expect(line).toEqual({ text: `${MARKER} 1` });",
      line: 1,
      column: 21,
      snippet: "{ text: `${MARKER} 1` });",
    },
    {
      edition: "3",
      name: "a template held in a const and given to a matcher",
      source: "const expected = `${MARKER} 1`;\nexpect(line).toBe(expected);",
      line: 2,
      column: 18,
      snippet: "expected);",
    },
    {
      edition: "3",
      name: "an imported constant in a template",
      source: 'import { MARKER } from "./marker.ts";\nexpect(line).toBe(`${MARKER}`);',
      line: 2,
      column: 18,
      snippet: "`${MARKER}`);",
    },
    {
      edition: "3",
      name: "a template inside an asymmetric matcher",
      source: "expect(line).toEqual(expect.stringContaining(`${MARKER}`));",
      line: 1,
      column: 21,
      snippet: "expect.stringContaining(`${MARKER}`));",
    },
    {
      edition: "3",
      name: "a tagged template with a substitution",
      source: "expect(line).toBe(String.raw`a${MARKER}`);",
      line: 1,
      column: 18,
      snippet: "String.raw`a${MARKER}`);",
    },
    {
      edition: "3",
      name: "a template after a negated matcher",
      source: "expect(line).not.toBe(`${MARKER}`);",
      line: 1,
      column: 22,
      snippet: "`${MARKER}`);",
    },
    {
      edition: "3",
      name: "a template given to a matcher on a soft expect",
      source: "expect.soft(line).toBe(`${MARKER} 1`);",
      line: 1,
      column: 23,
      snippet: "`${MARKER} 1`);",
    },
    {
      edition: "3",
      name: "a template given to a matcher on a polled expect",
      source: "await expect.poll(readLine).toBe(`${MARKER} 1`);",
      line: 1,
      column: 33,
      snippet: "`${MARKER} 1`);",
    },
    {
      edition: "3",
      name: "a template as the expected argument of assert",
      source: "assert.equal(line, `${MARKER} 1`);",
      line: 1,
      column: 19,
      snippet: "`${MARKER} 1`);",
    },
    {
      edition: "3",
      name: "a template held under satisfies",
      source: "expect(line).toBe(`${MARKER} 1` satisfies string);",
      line: 1,
      column: 18,
      snippet: "`${MARKER} 1` satisfies string);",
    },
    {
      edition: "4",
      name: "a template as the expected value of propertyVal",
      source: 'assert.propertyVal(row, "label", `${MARKER} 1`);',
      line: 1,
      column: 33,
      snippet: "`${MARKER} 1`);",
    },
    {
      edition: "4",
      name: "a template as the expected value of notPropertyVal",
      source: 'assert.notPropertyVal(row, "label", `${MARKER} 1`);',
      line: 1,
      column: 36,
      snippet: "`${MARKER} 1`);",
    },
    {
      edition: "4",
      name: "a template as the expected value of deepPropertyVal",
      source: 'assert.deepPropertyVal(row, "label", `${MARKER} 1`);',
      line: 1,
      column: 37,
      snippet: "`${MARKER} 1`);",
    },
    {
      edition: "4",
      name: "a template as the expected value of notDeepPropertyVal",
      source: 'assert.notDeepPropertyVal(row, "label", `${MARKER} 1`);',
      line: 1,
      column: 40,
      snippet: "`${MARKER} 1`);",
    },
    {
      edition: "4",
      name: "a template as the expected value of nestedPropertyVal",
      source: 'assert.nestedPropertyVal(row, "label", `${MARKER} 1`);',
      line: 1,
      column: 39,
      snippet: "`${MARKER} 1`);",
    },
    {
      edition: "4",
      name: "a template as the expected value of notNestedPropertyVal",
      source: 'assert.notNestedPropertyVal(row, "label", `${MARKER} 1`);',
      line: 1,
      column: 42,
      snippet: "`${MARKER} 1`);",
    },
    {
      edition: "4",
      name: "a template as the expected value of deepNestedPropertyVal",
      source: 'assert.deepNestedPropertyVal(row, "label", `${MARKER} 1`);',
      line: 1,
      column: 43,
      snippet: "`${MARKER} 1`);",
    },
    {
      edition: "4",
      name: "a template as the expected value of notDeepNestedPropertyVal",
      source: 'assert.notDeepNestedPropertyVal(row, "label", `${MARKER} 1`);',
      line: 1,
      column: 46,
      snippet: "`${MARKER} 1`);",
    },
  ])("flags $name under edition $edition", async ({ edition, source, line, column, snippet }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const pinned = createEdition(edition);
    assert(pinned.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const binding: CheckBinding = {
      ...CLAUSE,
      address: TEMPLATE_ADDRESS,
      forms: { "building-an-expected-value-from-a-template": TEMPLATE_ADDRESS },
      edition: pinned.value,
    };
    const prepared = check.createPreparedCheck({
      bindings: [binding],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: loaded.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: {
        file: filePath.value,
        readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({ outcome: "ok", value: source }),
      },
      pieces: [
        {
          modulePath: CLAUSE.pieceRoot,
          bindings: [binding],
          check: prepared.value,
        },
      ],
      parse: loaded.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [
          {
            file: FILE,
            check: TEMPLATE_ADDRESS,
            anchor: { line, column },
            snippet,
            remedy: {
              fix: "Building the expected text from a template can repeat the mistake in the implementation. Write the expected text out.",
              form: "building-an-expected-value-from-a-template",
            },
          },
        ],
        nativeExceptions: [],
        applicable: [TEMPLATE_ADDRESS],
        inapplicable: [],
      },
    });
  });

  it.each<AllowedTemplateRow>([
    { name: "a written-out expected value", source: 'expect(line).toBe("x 1");' },
    { name: "a template without a substitution", source: "expect(line).toBe(`x 1`);" },
    {
      name: "a template used as input",
      source: 'const input = `${MARKER} 1`;\nexpect(run(input)).toBe("x 1");',
    },
    { name: "a template in a test title", source: "it(`reads ${MARKER}`, run);" },
    { name: "a template as the actual value of assert", source: 'assert.equal(`${MARKER}`, "x");' },
    {
      name: "a template as the message of a one-argument assert",
      source: "assert.ok(found, `missing ${MARKER}`);",
    },
    {
      name: "a template as the message of assert",
      source: 'assert.equal(line, "x", `failed for ${MARKER}`);',
    },
    {
      name: "a template given to a call whose result is held in a const",
      source: "const expected = render(`${MARKER}`);\nexpect(line).toBe(expected);",
    },
    {
      name: "a template as the expected value of propertyVal before the fourth edition",
      source: 'assert.propertyVal(row, "label", `${MARKER} 1`);',
    },
    {
      name: "a template as the property name of propertyVal",
      source: 'assert.propertyVal(row, `${MARKER}`, "x");',
    },
  ])("allows $name under the third edition", async ({ source }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const thirdEdition = createEdition("3");
    assert(thirdEdition.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const binding: CheckBinding = {
      ...CLAUSE,
      address: TEMPLATE_ADDRESS,
      forms: { "building-an-expected-value-from-a-template": TEMPLATE_ADDRESS },
      edition: thirdEdition.value,
    };
    const prepared = check.createPreparedCheck({
      bindings: [binding],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: loaded.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: {
        file: filePath.value,
        readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({ outcome: "ok", value: source }),
      },
      pieces: [
        {
          modulePath: CLAUSE.pieceRoot,
          bindings: [binding],
          check: prepared.value,
        },
      ],
      parse: loaded.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: { hits: [], nativeExceptions: [], applicable: [TEMPLATE_ADDRESS], inapplicable: [] },
    });
  });

  it("leaves a template in an expected value unflagged under the second edition", async () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const binding: CheckBinding = {
      ...CLAUSE,
      address: TEMPLATE_ADDRESS,
      forms: { "building-an-expected-value-from-a-template": TEMPLATE_ADDRESS },
      edition: secondEdition.value,
    };
    const prepared = check.createPreparedCheck({
      bindings: [binding],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: loaded.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: {
        file: filePath.value,
        readText: vi
          .fn<WalkerFile["readText"]>()
          .mockReturnValue({ outcome: "ok", value: "expect(line).toBe(`${MARKER} 1`);" }),
      },
      pieces: [
        {
          modulePath: CLAUSE.pieceRoot,
          bindings: [binding],
          check: prepared.value,
        },
      ],
      parse: loaded.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: { hits: [], nativeExceptions: [], applicable: [TEMPLATE_ADDRESS], inapplicable: [] },
    });
  });

  it("reads a written-out expected value on the TypeScript 4.8.4 floor, which has no satisfies", async () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const thirdEdition = createEdition("3");
    assert(thirdEdition.outcome === "ok");
    const loaded = await loadParsePort({
      peers: typeScriptPeersNamed({
        installRoot: INSTALL_ROOT,
        installForm: "source",
        packageName: "typescript-floor",
      }),
    });
    assert(loaded.outcome === "ok");
    const binding: CheckBinding = {
      ...CLAUSE,
      address: TEMPLATE_ADDRESS,
      forms: { "building-an-expected-value-from-a-template": TEMPLATE_ADDRESS },
      edition: thirdEdition.value,
    };
    const prepared = check.createPreparedCheck({
      bindings: [binding],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: loaded.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: {
        file: filePath.value,
        readText: vi
          .fn<WalkerFile["readText"]>()
          .mockReturnValue({ outcome: "ok", value: 'expect(line).toBe("row 1");' }),
      },
      pieces: [
        {
          modulePath: CLAUSE.pieceRoot,
          bindings: [binding],
          check: prepared.value,
        },
      ],
      parse: loaded.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: { hits: [], nativeExceptions: [], applicable: [TEMPLATE_ADDRESS], inapplicable: [] },
    });
  });
});

describe("a receiver read through satisfies", () => {
  it("traces a receiver held under satisfies to the array literal it wraps", async () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const binding: CheckBinding = { ...CLAUSE, edition: firstEdition.value };
    const prepared = check.createPreparedCheck({
      bindings: [binding],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: loaded.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: {
        file: filePath.value,
        readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({
          outcome: "ok",
          value: '(["a"] satisfies string[]).join({ separator: "," });',
        }),
      },
      pieces: [{ modulePath: CLAUSE.pieceRoot, bindings: [binding], check: prepared.value }],
      parse: loaded.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [
          {
            file: FILE,
            check: ADDRESS,
            anchor: { line: 1, column: 0 },
            snippet: '(["a"] satisfies string[]).join({ separator: "," });',
            remedy: COMPUTING_METHOD_REMEDY,
          },
        ],
        nativeExceptions: [],
        applicable: [ADDRESS],
        inapplicable: [],
      },
    });
  });

  it.each([{ packageName: "typescript" }, { packageName: "typescript-floor" }] as const)(
    "reads a receiver no chain reaches as the unit's own on $packageName",
    async ({ packageName }) => {
      const filePath = createRepoPath(FILE);
      assert(filePath.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const loaded = await loadParsePort({
        peers: typeScriptPeersNamed({
          installRoot: INSTALL_ROOT,
          installForm: "source",
          packageName,
        }),
      });
      assert(loaded.outcome === "ok");
      const binding: CheckBinding = { ...CLAUSE, edition: firstEdition.value };
      const prepared = check.createPreparedCheck({
        bindings: [binding],
        repository: { ...REPOSITORY, files: [filePath.value] },
        syntaxApi: loaded.value.syntaxApi,
      });
      assert(prepared.outcome === "ok");

      const observed = observeWalkerFile({
        file: {
          file: filePath.value,
          readText: vi.fn<WalkerFile["readText"]>().mockReturnValue({
            outcome: "ok",
            value: '(rows ?? other).join({ separator: "," });',
          }),
        },
        pieces: [{ modulePath: CLAUSE.pieceRoot, bindings: [binding], check: prepared.value }],
        parse: loaded.value,
        escapes: [],
      });

      expect(observed).toEqual({
        outcome: "ok",
        value: { hits: [], nativeExceptions: [], applicable: [ADDRESS], inapplicable: [] },
      });
    },
  );
});
