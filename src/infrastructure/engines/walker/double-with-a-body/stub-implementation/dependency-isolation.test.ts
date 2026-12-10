import { assert, describe, expect, it, vi } from "vitest";

import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./dependency-isolation.ts";

const EMPTY_DISK = textsDisk({ root: "/repo", texts: {} });
const parsed = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

const FILE = "src/isolation.test.ts";
const ADDRESS: CheckAddressText = "double-with-a-body#stub-implementation";
const CLAUSE = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-25",
  checkSettings: {},
  settings: { module: "dependency-isolation.ts" },
} satisfies Omit<CheckBinding, "edition">;

describe("CD-25 existing dependency-isolation observations", () => {
  it("runs TypeScript 6 from the development install", () => {
    assert(parsed.outcome === "ok");

    const { version } = parsed.value.syntaxApi;

    expect(version).toMatch(/^6\./);
  });

  it.each([
    {
      name: "all-depth excluded directory",
      fileName: "src/node_modules/example.test.ts",
      kind: "skipped",
    },
    { name: "root-only excluded directory", fileName: "vendor/example.test.ts", kind: "skipped" },
    { name: "nested root-only directory", fileName: "src/vendor/example.test.ts", kind: "syntax" },
    { name: "TSX test", fileName: "src/example.test.tsx", kind: "syntax" },
    { name: "integration test", fileName: "src/example.integration.test.ts", kind: "syntax" },
    { name: "physical scripts test", fileName: "scripts/example.test.ts", kind: "syntax" },
    { name: "ordinary source", fileName: "src/example.ts", kind: "skipped" },
    { name: "non-TypeScript test", fileName: "src/example.test.js", kind: "skipped" },
    { name: "declaration-like test name", fileName: "src/example.d.test.ts", kind: "syntax" },
  ])("preserves test-family eligibility without a read for $name", ({ fileName, kind }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    assert(parsed.outcome === "ok");
    const prepared = check.createCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [file],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: parsed.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi.fn().mockReturnValue({
      outcome: "failed",
      error: { kind: "file-unreadable", file, detail: "unexpected read" },
    });

    const selected = prepared.value.createFileCheck({ file, readText });

    expect(selected).toMatchObject({ outcome: "ok", value: { kind } });
    expect(readText).not.toHaveBeenCalled();
  });

  it("attributes every implementation observation only to CD25 in order with eighty-character snippets", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source =
      "vi.fn(() => 1);\ncustom.mockImplementation(() => 2);\nconst marker = 'abcdefghijklmnopqrstuvwxyz';\n";
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;
    const prepared = check.createCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValueOnce({ line: 1, column: 0 })
      .mockReturnValueOnce({ line: 2, column: 0 });
    const observers = selected.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(observers.readNode);
    const statements = tree.getChildAt(0, tree);

    observers.readNode({ node: statements.getChildAt(0, tree).getChildAt(0, tree) });
    observers.readNode({ node: statements.getChildAt(1, tree).getChildAt(0, tree) });

    const finishedObservations = observers.readHits();

    expect(finishedObservations).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet:
          "vi.fn(() => 1); custom.mockImplementation(() => 2); const marker = 'abcdefghijkl…",
      },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet:
          "custom.mockImplementation(() => 2); const marker = 'abcdefghijklmnopqrstuvwxyz';…",
      },
    ]);
    expect(createAnchor.mock.calls).toEqual([[{ position: 0 }], [{ position: 16 }]]);
  });

  it("finishes with nothing to report when it has observed no implementation", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;
    const prepared = check.createCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [file.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const finished = prepared.value.readHits();

    expect(finished).toEqual({ outcome: "ok", value: [] });
  });

  it("preserves non-function arguments and any receiver's zero-argument replacement quirk", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = "vi.fn(7);\nforeign.mockImplementation();\n";
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;
    const prepared = check.createCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 5, column: 2 });
    const observers = selected.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(observers.readNode);
    const statements = tree.getChildAt(0, tree);

    observers.readNode({ node: statements.getChildAt(0, tree).getChildAt(0, tree) });
    observers.readNode({ node: statements.getChildAt(1, tree).getChildAt(0, tree) });

    const finishedObservations = observers.readHits();

    expect(finishedObservations).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 5, column: 2 },
        snippet: "vi.fn(7); foreign.mockImplementation(); ",
      },
      { check: ADDRESS, anchor: { line: 5, column: 2 }, snippet: "foreign.mockImplementation(); " },
    ]);
    expect(createAnchor.mock.calls).toEqual([[{ position: 0 }], [{ position: 10 }]]);
  });

  it("allows fixed-return fakes and preserves syntax gaps without reporting other disciplines", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source =
      "vi.fn();\nvi.fn().mockReturnValue(1);\nvi.fn().mockResolvedValue(1);\nvi.fn().mockReturnValueOnce(1);\nmock.mockImplementationOnce(() => 1);\nvitest.fn(() => 1);\nvi['fn'](() => 1);\nvi.mock('module');\nrows.filter(predicate);\nthrow failure;\nvi.fn;\n";
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;
    const prepared = check.createCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 5, column: 2 });
    const observers = selected.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(observers.readNode);
    const statements = tree.getChildAt(0, tree);

    observers.readNode({ node: statements.getChildAt(0, tree).getChildAt(0, tree) });
    observers.readNode({ node: statements.getChildAt(1, tree).getChildAt(0, tree) });
    observers.readNode({ node: statements.getChildAt(2, tree).getChildAt(0, tree) });
    observers.readNode({ node: statements.getChildAt(3, tree).getChildAt(0, tree) });
    observers.readNode({ node: statements.getChildAt(4, tree).getChildAt(0, tree) });
    observers.readNode({ node: statements.getChildAt(5, tree).getChildAt(0, tree) });
    observers.readNode({ node: statements.getChildAt(6, tree).getChildAt(0, tree) });
    observers.readNode({ node: statements.getChildAt(7, tree).getChildAt(0, tree) });
    observers.readNode({ node: statements.getChildAt(8, tree).getChildAt(0, tree) });
    observers.readNode({ node: statements.getChildAt(9, tree) });
    observers.readNode({ node: statements.getChildAt(10, tree).getChildAt(0, tree) });

    const finishedObservations = observers.readHits();

    expect(finishedObservations).toEqual([]);
    expect(createAnchor).not.toHaveBeenCalled();
  });
});

describe("the repository's declared test files", () => {
  it.each([
    { fileName: "src/order.spec.ts", kind: "syntax" },
    { fileName: "src/__tests__/order.ts", kind: "syntax" },
    { fileName: "src/order.test.ts", kind: "skipped" },
  ])("prepares $fileName as $kind under spec and __tests__", ({ fileName, kind }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    assert(parsed.outcome === "ok");
    const prepared = check.createCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [file],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: {
          suffixes: ["spec"],
          folders: ["__tests__"],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: parsed.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck({
      file,
      readText: () => ({ outcome: "ok", value: "" }),
    });

    expect(preparedFile).toMatchObject({ outcome: "ok", value: { kind } });
  });
});

it.each<{
  readonly edition: WrittenEdition;
  readonly hits: readonly { readonly anchor: Pick<Anchor, "line"> }[];
}>([
  {
    edition: "1",
    hits: [{ anchor: { line: 1 } }, { anchor: { line: 3 } }, { anchor: { line: 4 } }],
  },
  {
    edition: "2",
    hits: [
      { anchor: { line: 1 } },
      { anchor: { line: 2 } },
      { anchor: { line: 3 } },
      { anchor: { line: 4 } },
    ],
  },
])(
  "uses edition $edition to decide which stub implementations are findings",
  ({ edition, hits }) => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const selectedEdition = createEdition(edition);
    assert(selectedEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;
    const source = `vi.fn(() => 1);
jest.fn(() => 2);
jest.fn().mockImplementation(() => 3);
jest.spyOn(clock, 'now').mockImplementation(() => 4);
jest.fn().mockReturnValue(5);`;
    const prepared = check.createCheck({
      bindings: [{ ...CLAUSE, edition: selectedEdition.value }],
      repository: {
        files: [file.value],
        readPresence: () => "present",
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: file.value,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const observers = selected.value.createObservers({
      sourceFile: tree,
      createAnchor: ({ position }) => {
        const { line, character } = tree.getLineAndCharacterOfPosition(position);
        return { line: line + 1, column: character };
      },
    });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const read = (node: SyntaxNode): void => {
      readNode({ node });
      node.forEachChild(read);
    };

    read(tree);
    const findings = observers.readHits();

    expect(findings).toMatchObject(hits);
  },
);
