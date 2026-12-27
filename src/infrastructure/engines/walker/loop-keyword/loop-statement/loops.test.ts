import { assert, describe, expect, it, vi } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { Result } from "../../../../../domain/result.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { PieceFailure } from "../../../../../domain/runner/piece-failure-types.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import type { CodeLine } from "../../runner/pieces/code-text.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { PreparedFileCheck, WalkerFile } from "../../runner/pieces/walker-piece.ts";
import { defaultTypeScriptModules } from "../../runner/toolchain/typescript-parse.ts";
import { check } from "./loops.ts";

const EMPTY_DISK = textsDisk({ root: "/repo", texts: {} });

const FILE = "src/items.ts";
const ADDRESS: CheckAddressText = "loop-keyword#loop-statement";
const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();
const BINDING = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/infrastructure/engines/walker/loop-keyword/loop-statement",
  settingValues: {},
  settings: { module: "loops.ts" },
} satisfies Omit<CheckBinding, "edition">;

type EligibilityRow = {
  readonly name: string;
  readonly fileName: string;
  readonly expected: Result<PreparedFileCheck, PieceFailure>;
};

describe("loop observations on code text and counted-for redirect", () => {
  it("compacts and caps a long finding snippet", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      {
        source:
          "  for  (const entry of customerReconciliationEntriesWaitingForTheNextScheduledBillingCycleAndManualReview) visit(entry);",
        code: "  for  (const entry of customerReconciliationEntriesWaitingForTheNextScheduledBillingCycleAndManualReview) visit(entry);",
      },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({ file: filePath.value, readText: vi.fn() });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet:
          "for (const entry of customerReconciliationEntriesWaitingForTheNextScheduledBilli…",
      },
    ]);
  });

  it("reports all ordered findings for the selected check without reading the file text", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      {
        source: "for (const item of items) consume(item);",
        code: "for (const item of items) consume(item);",
      },
      {
        source: "for await (const chunk of stream) consume(chunk);",
        code: "for await (const chunk of stream) consume(chunk);",
      },
      {
        source: "for (let index = 0; index < size; index++) consume(index);",
        code: "for (let index = 0; index < size; index++) consume(index);",
      },
      { source: "while (ready) consume();", code: "while (ready) consume();" },
      { source: "do consume(); while (ready);", code: "do consume(); while (ready);" },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const readText = vi.fn<WalkerFile["readText"]>();
    const selected = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "for (const item of items) consume(item);",
      },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet: "for await (const chunk of stream) consume(chunk);",
      },
      {
        check: ADDRESS,
        anchor: { line: 3, column: 0 },
        snippet: "for (let index = 0; index < size; index++) consume(index);",
      },
      {
        check: ADDRESS,
        anchor: { line: 4, column: 0 },
        snippet: "while (ready) consume();",
      },
      {
        check: ADDRESS,
        anchor: { line: 5, column: 0 },
        snippet: "do consume(); while (ready);",
      },
    ]);
    expect(readText).not.toHaveBeenCalled();
  });

  it("retains every matching kind on one line and one finding for repeated instances of the same kind", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      {
        source: "for (x of xs); for (i=0;i<n;i++); while (ready);",
        code: "for (x of xs); for (i=0;i<n;i++); while (ready);",
      },
      {
        source: "for (x of xs); for (y of ys);",
        code: "for (x of xs); for (y of ys);",
      },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({ file: filePath.value, readText: vi.fn() });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "for (x of xs); for (i=0;i<n;i++); while (ready);",
      },
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "for (x of xs); for (i=0;i<n;i++); while (ready);",
      },
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "for (x of xs); for (i=0;i<n;i++); while (ready);",
      },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet: "for (x of xs); for (y of ys);",
      },
    ]);
  });

  it("does not read literal or comment contents as code and ignores unsupported header gaps without cross-rule findings", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      { source: "const literal = 'while (ready)';", code: "const literal = '             ';" },
      {
        source: "const stable = 1; // for (i=0;i<n;i++);",
        code: "const stable = 1;                      ",
      },
      { source: "  // while (ignored)", code: "                    " },
      { source: " /* for (item of ignored)", code: "                         " },
      { source: " * for (i=0;i<n;i++);", code: "                     " },
      { source: " */", code: "   " },
      {
        source: "for (const key in record) consume(key);",
        code: "for (const key in record) consume(key);",
      },
      { source: "for (const item", code: "for (const item" },
      { source: "of items) consume(item);", code: "of items) consume(item);" },
      {
        source: "for (const [item = load()] of items) consume(item);",
        code: "for (const [item = load()] of items) consume(item);",
      },
      {
        source: "for (let index = 0; ready(index); index++) consume(index);",
        code: "for (let index = 0; ready(index); index++) consume(index);",
      },
      { source: "for await (i=0;i<n;i++);", code: "for await (i=0;i<n;i++);" },
      {
        source: "switch (value) { default: otherRule; }",
        code: "switch (value) { default: otherRule; }",
      },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({ file: filePath.value, readText: vi.fn() });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([]);
  });

  it("does not report a loop written inside a plain string literal", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      {
        source: 'const text = "while (ready) consume();";',
        code: 'const text = "                        ";',
      },
      {
        source: "const other = 'for (const item of items) consume(item);';",
        code: "const other = '                                        ';",
      },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({ file: filePath.value, readText: vi.fn() });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([]);
  });

  it("does not report a loop written inside template literal text", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      {
        source: "const plain = `while (ready) consume();`;",
        code: "const plain = `                        `;",
      },
      {
        source: `const around = \`run \${label} for (const item of items) consume(item); end\`;`,
        code: `const around = \`    \${label}                                             \`;`,
      },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({ file: filePath.value, readText: vi.fn() });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([]);
  });

  it("collapses whole-line whitespace and truncates only above eighty characters", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      {
        source:
          "  while\t (ready)   { }   abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghij  ",
        code: "  while\t (ready)   { }   abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghij  ",
      },
      {
        source:
          "  while\t (ready)   { }   abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijk  ",
        code: "  while\t (ready)   { }   abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijk  ",
      },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({ file: filePath.value, readText: vi.fn() });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "while (ready) { } abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghij",
      },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet:
          "while (ready) { } abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghij…",
      },
    ]);
  });

  it("returns no findings for an observed clean transformation", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      {
        source: "const doubled = items.map(item => item * 2);",
        code: "const doubled = items.map(item => item * 2);",
      },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({ file: filePath.value, readText: vi.fn() });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([]);
  });

  it.each([
    {
      name: "flags a for...in header at edition 2",
      edition: "2",
      code: "for (const key in prices) visit(key);",
      expected: [
        {
          check: ADDRESS,
          anchor: { line: 1, column: 0 },
          snippet: "for (const key in prices) visit(key);",
        },
      ],
    },
    {
      name: "leaves a for...in header to edition 2",
      edition: "1",
      code: "for (const key in prices) visit(key);",
      expected: [],
    },
    {
      name: "leaves `in` used as an operator alone at edition 2",
      edition: "2",
      code: 'const known = "id" in value;',
      expected: [],
    },
    {
      name: "reports a counted for whose test uses `in` once at edition 2",
      edition: "2",
      code: 'for (let index = 0; "id" in value; index++) drop(value);',
      expected: [
        {
          check: ADDRESS,
          anchor: { line: 1, column: 0 },
          snippet: 'for (let index = 0; "id" in value; index++) drop(value);',
        },
      ],
    },
    {
      name: "reports a for...of over a member named in once at edition 2",
      edition: "2",
      code: "for (const edge of graph.in) visit(edge);",
      expected: [
        {
          check: ADDRESS,
          anchor: { line: 1, column: 0 },
          snippet: "for (const edge of graph.in) visit(edge);",
        },
      ],
    },
    {
      name: "reports a for...of that destructures a key named in once at edition 2",
      edition: "2",
      code: "for (const { in: from } of routes) visit(from);",
      expected: [
        {
          check: ADDRESS,
          anchor: { line: 1, column: 0 },
          snippet: "for (const { in: from } of routes) visit(from);",
        },
      ],
    },
    {
      name: "reports a counted for that reads a member named in once at edition 2",
      edition: "2",
      code: "for (let index = 0, end = range.in; index < end; index++) visit(index);",
      expected: [
        {
          check: ADDRESS,
          anchor: { line: 1, column: 0 },
          snippet: "for (let index = 0, end = range.in; index < end; index++) visit(index);",
        },
      ],
    },
    {
      name: "flags a for...in header that binds no declaration at edition 2",
      edition: "2",
      code: "for (key in prices) visit(key);",
      expected: [
        {
          check: ADDRESS,
          anchor: { line: 1, column: 0 },
          snippet: "for (key in prices) visit(key);",
        },
      ],
    },
    {
      name: "flags a for...in header that destructures its key at edition 2",
      edition: "2",
      code: "for (const [key] in prices) visit(key);",
      expected: [
        {
          check: ADDRESS,
          anchor: { line: 1, column: 0 },
          snippet: "for (const [key] in prices) visit(key);",
        },
      ],
    },
    {
      name: "flags a for...in header that destructures its key as an object at edition 2",
      edition: "2",
      code: "for (const { length } in prices) visit(length);",
      expected: [
        {
          check: ADDRESS,
          anchor: { line: 1, column: 0 },
          snippet: "for (const { length } in prices) visit(length);",
        },
      ],
    },
    {
      name: "leaves a test.for table with a key named in alone at edition 2",
      edition: "2",
      code: 'test.for([{ in: 1, out: 2 }])("maps", run);',
      expected: [],
    },
  ] as const)("$name", ({ edition, code, expected }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const selectedEdition = createEdition(edition);
    assert(selectedEdition.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: selectedEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({ file: filePath.value, readText: vi.fn() });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines: [{ source: code, code }] });

    expect(hits).toEqual(expected);
  });

  it("reads each binding's own edition on one line", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [
        { ...BINDING, edition: firstEdition.value },
        { ...BINDING, address: "loop-keyword#key-loops", edition: secondEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({ file: filePath.value, readText: vi.fn() });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({
      codeLines: [
        {
          source: "for (const key in prices) visit(key);",
          code: "for (const key in prices) visit(key);",
        },
        { source: "while (queue.length) queue.pop();", code: "while (queue.length) queue.pop();" },
      ],
    });

    expect(hits).toEqual([
      {
        check: "loop-keyword#key-loops",
        anchor: { line: 1, column: 0 },
        snippet: "for (const key in prices) visit(key);",
      },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet: "while (queue.length) queue.pop();",
      },
      {
        check: "loop-keyword#key-loops",
        anchor: { line: 2, column: 0 },
        snippet: "while (queue.length) queue.pop();",
      },
    ]);
  });

  it("never reads the file text itself for an eligible file", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const readText = vi.fn<WalkerFile["readText"]>();

    const selected = prepared.value.createFileCheck({ file: filePath.value, readText });

    expect(selected).toEqual({
      outcome: "ok",
      value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
    });
    expect(readText).not.toHaveBeenCalled();
  });

  it.each<EligibilityRow>([
    {
      name: "all-depth exclusion",
      fileName: "src/node_modules/items.ts",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
    {
      name: "root-only exclusion",
      fileName: "vendor/items.ts",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
    {
      name: "nested root-only directory",
      fileName: "src/vendor/items.ts",
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "TSX source",
      fileName: "src/items.tsx",
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "test source",
      fileName: "src/items.test.ts",
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "declaration source",
      fileName: "src/items.d.ts",
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "physical script",
      fileName: "scripts/items.ts",
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "non-TypeScript candidate",
      fileName: "src/items.js",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
  ])("preserves composed source-family eligibility for $name", ({ fileName, expected }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [file],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const readText = vi.fn<WalkerFile["readText"]>();

    const selected = prepared.value.createFileCheck({ file, readText });

    expect(selected).toEqual(expected);
    expect(readText).not.toHaveBeenCalled();
  });
});
