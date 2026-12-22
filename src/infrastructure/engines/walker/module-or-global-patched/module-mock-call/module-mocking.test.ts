import { assert, describe, expect, it, vi } from "vitest";

import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { WalkerFile, WalkerRepository } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./module-mocking.ts";

const EMPTY_DISK = textsDisk({ root: "/repo", texts: {} });
const parsed = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

const FILE = "src/modules.test.ts";
const ADDRESS: CheckAddressText = "module-or-global-patched#module-mock-call";
const BINDING = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-26",
  checkSettings: {},
  settings: { module: "module-mocking.ts" },
} satisfies Omit<CheckBinding, "edition">;

describe("the typescript line", () => {
  it("loads TypeScript 6 from the development install", () => {
    assert(parsed.outcome === "ok");

    const version = parsed.value.syntaxApi.version;

    expect(version).toMatch(/^6\./);
  });
});

describe("Existing literal module-mock observations", () => {
  it.each([
    { name: "test file", fileName: "src/example.test.ts" },
    {
      name: "file outside the declared test suffixes",
      fileName: "src/example.ts",
    },
  ])("prepares a $name it is handed for syntax without a read", ({ fileName }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    assert(parsed.outcome === "ok");
    const prepared = check.createCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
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

    const preparedFile = prepared.value.createFileCheck({ file, readText });

    expect(preparedFile).toEqual({
      outcome: "ok",
      value: { kind: "syntax", createObservers: expect.any(Function) },
    });
    expect(readText).not.toHaveBeenCalled();
  });

  it("skips a file without a read when it has no bindings", () => {
    const file = repoPathSchema.parse(FILE);
    assert(parsed.outcome === "ok");
    const prepared = check.createCheck({
      bindings: [],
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
    const readText = vi.fn();

    const preparedFile = prepared.value.createFileCheck({ file, readText });

    expect(preparedFile).toEqual({ outcome: "ok", value: { kind: "skipped" } });
    expect(readText).not.toHaveBeenCalled();
  });

  it("returns every literal module-mock call in order including zero arguments", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source =
      "vi.mock('module');\nvi.mock();\nconst marker = 'abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz';\n";
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const prepared = check.createCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValueOnce({ line: 1, column: 0 })
      .mockReturnValueOnce({ line: 2, column: 0 });
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const statements = tree.getChildAt(0, tree);

    readNode({ node: statements.getChildAt(0, tree).getChildAt(0, tree) });
    readNode({ node: statements.getChildAt(1, tree).getChildAt(0, tree) });

    const hits = observers.readHits();

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet:
          "vi.mock('module'); vi.mock(); const marker = 'abcdefghijklmnopqrstuvwxyzabcdefgh…",
      },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet:
          "vi.mock(); const marker = 'abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz'…",
      },
    ]);
    expect(createAnchor.mock.calls).toEqual([[{ position: 0 }], [{ position: 19 }]]);
  });

  it("finishes with nothing to report when it has observed no module-mock call", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const repository: WalkerRepository = {
      files: [file.value],
      readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    };
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const bindings = [{ ...BINDING, edition: firstEdition.value }];
    const prepared = check.createCheck({ bindings, repository, syntaxApi });
    assert(prepared.outcome === "ok");

    const finished = prepared.value.readHits();

    expect(finished).toEqual({ outcome: "ok", value: [] });
  });

  it("retains the literal receiver match even when vi is locally shadowed", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const repository: WalkerRepository = {
      files: [filePath.value],
      readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    };
    const source = "const vi = local;\nvi.mock('module');\n";
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const prepared = check.createCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository,
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 5, column: 2 });
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const statements = tree.getChildAt(0, tree);

    readNode({ node: statements.getChildAt(1, tree).getChildAt(0, tree) });

    const hits = observers.readHits();

    expect(hits).toEqual([
      { check: ADDRESS, anchor: { line: 5, column: 2 }, snippet: "vi.mock('module'); " },
    ]);
    expect(createAnchor).toHaveBeenCalledExactlyOnceWith({ position: 18 });
  });

  it("excludes aliases, computed members, other mocking methods and CD25 observations", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const repository: WalkerRepository = {
      files: [filePath.value],
      readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    };
    const source =
      "jest.mock('module');\nvitest.mock('module');\nvi['mock']('module');\nvi.doMock('module');\nvi.fn(() => 1);\nmock.mockImplementation(() => 1);\nvi.mock;\n";
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const prepared = check.createCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository,
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 5, column: 2 });
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const statements = tree.getChildAt(0, tree);

    readNode({ node: statements.getChildAt(0, tree).getChildAt(0, tree) });
    readNode({ node: statements.getChildAt(1, tree).getChildAt(0, tree) });
    readNode({ node: statements.getChildAt(2, tree).getChildAt(0, tree) });
    readNode({ node: statements.getChildAt(3, tree).getChildAt(0, tree) });
    readNode({ node: statements.getChildAt(4, tree).getChildAt(0, tree) });
    readNode({ node: statements.getChildAt(5, tree).getChildAt(0, tree) });
    readNode({ node: statements.getChildAt(6, tree).getChildAt(0, tree) });

    const hits = observers.readHits();

    expect(hits).toEqual([]);
    expect(createAnchor).not.toHaveBeenCalled();
  });
});

describe("Global patches in edition 2", () => {
  it.each([
    { edition: "2", source: "vi.stubGlobal('focus', value);" },
    { edition: "3", source: "vi.stubGlobal('focus', value);" },
    { edition: "2", source: "vi.stubEnv('MODE', 'test');" },
    { edition: "3", source: "vi['stubEnv']('MODE', 'test');" },
  ] as const)("reports $source in edition $edition", ({ edition, source }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const rowEdition = createEdition(edition);
    assert(rowEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const repository: WalkerRepository = {
      files: [filePath.value],
      readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    };
    const syntaxApi = parsed.value.syntaxApi;
    const bindings = [{ ...BINDING, edition: rowEdition.value }];
    const prepared = check.createCheck({ bindings, repository, syntaxApi });
    assert(prepared.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 5, column: 2 });
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);

    readNode({ node: tree.getChildAt(0, tree).getChildAt(0, tree).getChildAt(0, tree) });

    const hits = observers.readHits();

    expect(hits).toEqual([{ check: ADDRESS, anchor: { line: 5, column: 2 }, snippet: source }]);
  });

  it.each([
    { source: "process.env['MODE'] = 'test';" },
    { source: "++process.env.COUNT;" },
    { source: "process.env['COUNT']--;" },
  ])("reports the environment write $source", ({ source }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const repository: WalkerRepository = {
      files: [filePath.value],
      readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    };
    const syntaxApi = parsed.value.syntaxApi;
    const bindings = [{ ...BINDING, edition: secondEdition.value }];
    const prepared = check.createCheck({ bindings, repository, syntaxApi });
    assert(prepared.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 5, column: 2 });
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);

    readNode({ node: tree.getChildAt(0, tree).getChildAt(0, tree).getChildAt(0, tree) });

    const hits = observers.readHits();

    expect(hits).toEqual([{ check: ADDRESS, anchor: { line: 5, column: 2 }, snippet: source }]);
  });

  it.each([
    {
      name: "keeps a global stub out of edition 1",
      edition: "1",
      source: "vi.stubGlobal('focus', value);",
    },
    {
      name: "keeps an environment stub out of edition 1",
      edition: "1",
      source: "vi.stubEnv('MODE', 'test');",
    },
    {
      name: "does not follow a local environment alias",
      edition: "2",
      source: "environment.MODE = 'test';",
    },
    {
      name: "leaves spyOn calls outside the patch check",
      edition: "2",
      source: "vi.spyOn(globalThis, 'fetch');",
    },
  ] as const)("$name", ({ edition, source }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const rowEdition = createEdition(edition);
    assert(rowEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const repository: WalkerRepository = {
      files: [filePath.value],
      readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    };
    const syntaxApi = parsed.value.syntaxApi;
    const bindings = [{ ...BINDING, edition: rowEdition.value }];
    const prepared = check.createCheck({ bindings, repository, syntaxApi });
    assert(prepared.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 5, column: 2 });
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);

    readNode({ node: tree.getChildAt(0, tree).getChildAt(0, tree).getChildAt(0, tree) });

    const hits = observers.readHits();

    expect(hits).toEqual([]);
  });
});

it.each([
  {
    edition: "1",
    hits: [
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet:
          "vi.mock('./store'); jest.mock('./store'); jest.doMock('./store'); jest.unstable_…",
      },
    ],
  },
  {
    edition: "2",
    hits: [
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet:
          "vi.mock('./store'); jest.mock('./store'); jest.doMock('./store'); jest.unstable_…",
      },
    ],
  },
  {
    edition: "3",
    hits: [
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet:
          "vi.mock('./store'); jest.mock('./store'); jest.doMock('./store'); jest.unstable_…",
      },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet:
          "jest.mock('./store'); jest.doMock('./store'); jest.unstable_mockModule('./store'…",
      },
      {
        check: ADDRESS,
        anchor: { line: 3, column: 0 },
        snippet:
          "jest.doMock('./store'); jest.unstable_mockModule('./store', () => ({})); jest.sp…",
      },
      {
        check: ADDRESS,
        anchor: { line: 4, column: 0 },
        snippet:
          "jest.unstable_mockModule('./store', () => ({})); jest.spyOn(globalThis, 'fetch')…",
      },
    ],
  },
] as const)(
  "uses edition $edition to decide which module calls are findings",
  ({ edition, hits }) => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const selectedEdition = createEdition(edition);
    assert(selectedEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;
    const source = `vi.mock('./store');
jest.mock('./store');
jest.doMock('./store');
jest.unstable_mockModule('./store', () => ({}));
jest.spyOn(globalThis, 'fetch').mockImplementation(() => response);`;
    const prepared = check.createCheck({
      bindings: [{ ...BINDING, edition: selectedEdition.value }],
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

    expect(findings).toEqual(hits);
  },
);

it.each<{
  readonly name: string;
  readonly earlierEdition: "2" | "3";
  readonly laterEdition: "3" | "4";
  readonly source: string;
}>([
  {
    name: "reports a Jest module mock only for the edition 3 binding in a mixed selection",
    earlierEdition: "2",
    laterEdition: "3",
    source: "jest.mock('./store');",
  },
  {
    name: "reports an environment write through an assertion only for edition 4 in a mixed selection",
    earlierEdition: "3",
    laterEdition: "4",
    source: "(process.env as Record<string, string>).MODE = 'test';",
  },
])("$name", ({ earlierEdition, laterEdition, source }) => {
  const earlier = createEdition(earlierEdition);
  const later = createEdition(laterEdition);
  assert(earlier.outcome === "ok");
  assert(later.outcome === "ok");
  assert(parsed.outcome === "ok");
  const file = repoPathSchema.parse(FILE);
  const { syntaxApi } = parsed.value;
  const prepared = check.createCheck({
    bindings: [
      {
        ...BINDING,
        address: "module-or-global-patched#older-module-mock-call",
        edition: earlier.value,
      },
      { ...BINDING, edition: later.value },
    ],
    repository: {
      files: [file],
      readPresence: () => "present",
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    },
    syntaxApi,
  });
  assert(prepared.outcome === "ok");
  const selected = prepared.value.createFileCheck({
    file,
    readText: () => ({ outcome: "ok", value: source }),
  });
  assert(selected.outcome === "ok");
  assert(selected.value.kind === "syntax");
  const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
  const observers = selected.value.createObservers({
    sourceFile: tree,
    createAnchor: () => ({ line: 1, column: 0 }),
  });
  const { readNode } = observers;
  assert.isDefined(readNode);

  readNode({ node: tree.getChildAt(0, tree).getChildAt(0, tree).getChildAt(0, tree) });
  const hits = observers.readHits();

  expect(hits).toEqual([{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: source }]);
});
