import { assert, describe, expect, it, vi } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { Result } from "../../../../../domain/result.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { PieceFailure } from "../../../../../domain/runner/piece-failure-types.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import type { CodeLine } from "../../runner/pieces/code-text.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { PreparedFileCheck, WalkerFile } from "../../runner/pieces/walker-piece.ts";
import { defaultTypeScriptModules } from "../../runner/toolchain/typescript-parse.ts";
import { check } from "./clock-sources.ts";

const EMPTY_DISK = textsDisk({ root: "/repo", texts: {} });

const FILE = "src/clock-source.ts";
const ADDRESS: CheckAddressText = "date-used-directly#clock-sources";
const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();
const CLAUSE = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-17",
  settingValues: {},
  settings: { module: "clock-sources.ts" },
} satisfies Omit<CheckBinding, "edition">;

type MembershipRow = {
  readonly name: string;
  readonly fileName: string;
  readonly expected: Result<PreparedFileCheck, PieceFailure>;
};

describe("CD-17 clock observations on code text", () => {
  it("returns all line findings in order with one hit per line and full uncollapsed snippets", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      {
        source: "  const first = new Date().getTime();",
        code: "  const first = new Date().getTime();",
      },
      { source: "  Date.now(); new Date();", code: "  Date.now(); new Date();" },
      {
        source:
          '  const description = "abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz";   Date.now();  ',
        code: '  const description = "                                                                              ";   Date.now();  ',
      },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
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
        snippet: "const first = new Date().getTime();",
      },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet: "Date.now(); new Date();",
      },
      {
        check: ADDRESS,
        anchor: { line: 3, column: 0 },
        snippet:
          'const description = "abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz";   Date.now();',
      },
    ]);
  });

  it("reports construction without parentheses and does not read comment or string contents as code", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      { source: "// Date.now()", code: "             " },
      { source: 'const literal = "new Date";', code: 'const literal = "        ";' },
      { source: "const constructor = new Date;", code: "const constructor = new Date;" },
      { source: "/* Date.now() */", code: "                " },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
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
        anchor: { line: 3, column: 0 },
        snippet: "const constructor = new Date;",
      },
    ]);
  });

  it("does not report a clock read written inside a plain string literal", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      { source: 'const note = "Date.now()";', code: 'const note = "          ";' },
      { source: "const quoted = 'new Date()';", code: "const quoted = '          ';" },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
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

  it("does not report a clock read written inside template literal text", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      { source: "const plain = `Date.now()`;", code: "const plain = `          `;" },
      {
        source: `const around = \`at \${label} new Date() done\`;`,
        code: `const around = \`   \${label}                \`;`,
      },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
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

  it("still reports a clock read inside a template substitution", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      {
        source: `const stamped = \`at \${Date.now()} done\`;`,
        code: `const stamped = \`   \${Date.now()}     \`;`,
      },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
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
        snippet: `const stamped = \`at \${Date.now()} done\`;`,
      },
    ]);
  });

  it("keeps exact-spelling gaps and accepts an injected clock", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      { source: "Date.now ( );", code: "Date.now ( );" },
      { source: "new\tDate();", code: "new\tDate();" },
      { source: "Date();", code: "Date();" },
      { source: "performance.now();", code: "performance.now();" },
      { source: "clock.now();", code: "clock.now();" },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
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

  it("at edition 2 reports each line that reads or waits on the current time", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const editionTwoClause: CheckBinding = { ...CLAUSE, edition: secondEdition.value };
    const codeLines: readonly CodeLine[] = [
      {
        source: "const startedAt = performance.now();",
        code: "const startedAt = performance.now();",
      },
      {
        source: "const high = process.hrtime.bigint();",
        code: "const high = process.hrtime.bigint();",
      },
      { source: "setTimeout(done, 10);", code: "setTimeout(done, 10);" },
      {
        source: "const ticker = setInterval(tick, 10);",
        code: "const ticker = setInterval(tick, 10);",
      },
      { source: "setImmediate(done);", code: "setImmediate(done);" },
      { source: "const stampedAt = new Date();", code: "const stampedAt = new Date();" },
      { source: "const bare = new Date;", code: "const bare = new Date;" },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [editionTwoClause],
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
        snippet: "const startedAt = performance.now();",
      },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet: "const high = process.hrtime.bigint();",
      },
      { check: ADDRESS, anchor: { line: 3, column: 0 }, snippet: "setTimeout(done, 10);" },
      {
        check: ADDRESS,
        anchor: { line: 4, column: 0 },
        snippet: "const ticker = setInterval(tick, 10);",
      },
      { check: ADDRESS, anchor: { line: 5, column: 0 }, snippet: "setImmediate(done);" },
      {
        check: ADDRESS,
        anchor: { line: 6, column: 0 },
        snippet: "const stampedAt = new Date();",
      },
      { check: ADDRESS, anchor: { line: 7, column: 0 }, snippet: "const bare = new Date;" },
    ]);
  });

  it("at edition 2 leaves a Date built from a value, a parsed date and a timer on a receiver", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const editionTwoClause: CheckBinding = { ...CLAUSE, edition: secondEdition.value };
    const codeLines: readonly CodeLine[] = [
      {
        source: "const parsed = new Date(request.text);",
        code: "const parsed = new Date(request.text);",
      },
      { source: "const spaced = new Date( stamp );", code: "const spaced = new Date( stamp );" },
      {
        source: "const read = Date.parse(request.text);",
        code: "const read = Date.parse(request.text);",
      },
      { source: "socket.setTimeout(1000);", code: "socket.setTimeout(1000);" },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [editionTwoClause],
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

  it("at edition 2 leaves a timer name written straight before a colon, as a member or a key", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const editionTwoClause: CheckBinding = { ...CLAUSE, edition: secondEdition.value };
    const codeLines: readonly CodeLine[] = [
      {
        source: "  readonly setTimeout: (run: () => void, wait: number) => void;",
        code: "  readonly setTimeout: (run: () => void, wait: number) => void;",
      },
      {
        source: "  readonly setInterval?: (run: () => void, wait: number) => void;",
        code: "  readonly setInterval?: (run: () => void, wait: number) => void;",
      },
      {
        source: "  setImmediate: (run) => queue.push(run),",
        code: "  setImmediate: (run) => queue.push(run),",
      },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [editionTwoClause],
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

  it("at edition 2 still reports a timer name used as a reference, a shorthand key, an import or a ternary branch", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const editionTwoClause: CheckBinding = { ...CLAUSE, edition: secondEdition.value };
    const codeLines: readonly CodeLine[] = [
      { source: "const later = setTimeout;", code: "const later = setTimeout;" },
      { source: "const ports = { setInterval };", code: "const ports = { setInterval };" },
      {
        source: 'import { setImmediate } from "node:timers";',
        code: 'import { setImmediate } from "           ";',
      },
      {
        source: "const wait = ready ? setTimeout : skip;",
        code: "const wait = ready ? setTimeout : skip;",
      },
      {
        source: "const other = ready ? skip : setTimeout;",
        code: "const other = ready ? skip : setTimeout;",
      },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [editionTwoClause],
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
      { check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "const later = setTimeout;" },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet: "const ports = { setInterval };",
      },
      {
        check: ADDRESS,
        anchor: { line: 3, column: 0 },
        snippet: 'import { setImmediate } from "node:timers";',
      },
      {
        check: ADDRESS,
        anchor: { line: 4, column: 0 },
        snippet: "const wait = ready ? setTimeout : skip;",
      },
      {
        check: ADDRESS,
        anchor: { line: 5, column: 0 },
        snippet: "const other = ready ? skip : setTimeout;",
      },
    ]);
  });

  it("at edition 2 reports a Date whose argument wraps onto the next line", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const editionTwoClause: CheckBinding = { ...CLAUSE, edition: secondEdition.value };
    const codeLines: readonly CodeLine[] = [
      { source: "const parsed = new Date(", code: "const parsed = new Date(" },
      { source: "  request.text,", code: "  request.text," },
      { source: ");", code: ");" },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [editionTwoClause],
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
      { check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "const parsed = new Date(" },
    ]);
  });

  it("reads each binding's line with the patterns of its own edition", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const [firstEdition, secondEdition] = editions.value;
    const teamAddress: CheckAddressText = "acme-clock#clock-sources";
    const codeLines: readonly CodeLine[] = [
      { source: "const parsed = new Date(text);", code: "const parsed = new Date(text);" },
      { source: "const started = performance.now();", code: "const started = performance.now();" },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [
        { ...CLAUSE, edition: firstEdition },
        { ...CLAUSE, address: teamAddress, edition: secondEdition },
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

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([
      { check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "const parsed = new Date(text);" },
      {
        check: teamAddress,
        anchor: { line: 2, column: 0 },
        snippet: "const started = performance.now();",
      },
    ]);
  });

  it("at edition 1 still reports a Date built from a value and leaves the other clock reads", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      {
        source: "const parsed = new Date(request.text);",
        code: "const parsed = new Date(request.text);",
      },
      {
        source: "const startedAt = performance.now();",
        code: "const startedAt = performance.now();",
      },
      { source: "setTimeout(done, 10);", code: "setTimeout(done, 10);" },
    ];
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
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
        snippet: "const parsed = new Date(request.text);",
      },
    ]);
  });

  it("never reads the file text itself for an eligible file", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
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

  it.each<MembershipRow>([
    {
      name: "all-depth exclusion",
      fileName: "src/node_modules/clock.ts",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
    {
      name: "root-only exclusion",
      fileName: "vendor/clock.ts",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
    {
      name: "nested root-only directory",
      fileName: "src/vendor/clock.ts",
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "ordinary TSX source",
      fileName: "src/Clock.tsx",
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "test source",
      fileName: "src/clock.test.ts",
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "declaration source",
      fileName: "src/clock.d.ts",
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "physical script member",
      fileName: "scripts/clock.ts",
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "non-TypeScript union input",
      fileName: "src/clock.js",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
  ])("preserves exact source membership for $name", ({ fileName, expected }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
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
