import { assert, describe, expect, it, vi } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { TestFiles } from "../../../../../domain/settings/test-files.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import type { CodeLine } from "../../runner/pieces/code-text.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { WalkerFile } from "../../runner/pieces/walker-piece.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./switch-defaults.ts";

const EMPTY_DISK = textsDisk({ root: "/repo", texts: {} });
const TEST_FILES: TestFiles = {
  suffixes: ["test", "spec"],
  folders: [],
  integrationSuffixes: ["integration"],
};
const loadedParsePort = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

const FILE = "src/state.ts";
const ADDRESS: CheckAddressText = "default-on-a-closed-union#default-arm";
const BINDING = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/infrastructure/engines/walker/default-on-a-closed-union/default-arm",
  settingValues: {},
  settings: { module: "switch-defaults.ts" },
} satisfies Omit<CheckBinding, "edition">;

describe("switch default arms on code text", () => {
  it("compacts and caps a long finding snippet", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      { source: "switch (selection) {", code: "switch (selection) {" },
      {
        source:
          "  default:  process(customerReconciliationEntriesWaitingForTheNextScheduledBillingCycleAndManualReview);",
        code: "  default:  process(customerReconciliationEntriesWaitingForTheNextScheduledBillingCycleAndManualReview);",
      },
      { source: "}", code: "}" },
    ];
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>(),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet:
          "default: process(customerReconciliationEntriesWaitingForTheNextScheduledBillingC…",
      },
    ]);
  });

  it("reports ordered findings without reading text", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      { source: "switch (first) {", code: "switch (first) {" },
      { source: "case 'a': return 1;", code: "case ' ': return 1;" },
      { source: "  default: first;", code: "  default: first;" },
      { source: "}", code: "}" },
      {
        source: "switch (second) { default: second; }",
        code: "switch (second) { default: second; }",
      },
    ];
    const readText = vi.fn<WalkerFile["readText"]>();
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    const finished = prepared.value.readHits();

    expect(hits).toEqual([
      { check: ADDRESS, anchor: { line: 3, column: 0 }, snippet: "default: first;" },
      {
        check: ADDRESS,
        anchor: { line: 5, column: 0 },
        snippet: "switch (second) { default: second; }",
      },
    ]);
    expect(readText).not.toHaveBeenCalled();
    expect(finished).toEqual({ outcome: "ok", value: [] });
  });

  it("preserves same-line opener ordering, one hit per line, numeric close depth and arm boundaries", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      {
        source: "default: before; switch (value) { default: twice; }",
        code: "default: before; switch (value) { default: twice; }",
      },
      { source: "default: outside;", code: "default: outside;" },
      { source: "switch (outer) {", code: "switch (outer) {" },
      { source: "{ }", code: "{ }" },
      { source: "default: premature miss;", code: "default: premature miss;" },
      { source: "switch (next) {", code: "switch (next) {" },
      {
        source: "object.default: ignore; mydefault: ignore;",
        code: "object.default: ignore; mydefault: ignore;",
      },
      { source: "default: final; }", code: "default: final; }" },
    ];
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>(),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "default: before; switch (value) { default: twice; }",
      },
      { check: ADDRESS, anchor: { line: 8, column: 0 }, snippet: "default: final; }" },
    ]);
  });

  it("ignores switch and default text inside comments without changing depth", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      {
        source: "// switch (ignored) { default: ignored; }",
        code: "                                         ",
      },
      {
        source: "/* switch (ignored) { default: ignored; } */",
        code: "                                            ",
      },
      { source: "/*", code: "  " },
      {
        source: " * switch (ignored) { default: ignored; }",
        code: "                                         ",
      },
      { source: " */", code: "   " },
      { source: "switch (retained) {", code: "switch (retained) {" },
      { source: "// }", code: "    " },
      { source: "default: still observed; }", code: "default: still observed; }" },
    ];
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>(),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 8, column: 0 },
        snippet: "default: still observed; }",
      },
    ]);
  });

  it("reports a real switch default followed by a comment on the same line", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      {
        source: "switch (value) { default: real; } // switch (other) { default: comment; }",
        code: "switch (value) { default: real; }                                        ",
      },
    ];
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>(),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "switch (value) { default: real; } // switch (other) { default: comment; }",
      },
    ]);
  });

  it("does not track a switch keyword split from its parenthesis across lines", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      { source: "switch", code: "switch" },
      { source: "(value) {", code: "(value) {" },
      { source: "default: split miss;", code: "default: split miss;" },
      { source: "}", code: "}" },
    ];
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>(),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([]);
  });

  it("reports no default arm for a switch and default inside a string literal", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      {
        source: "const text = 'switch (value) { default: ignored; }';",
        code: "const text = '                                    ';",
      },
    ];
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>(),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([]);
  });

  it("reports no default arm for a switch and default inside a template literal", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      {
        source: "const text = `switch (value) { default: ignored; }`;",
        code: "const text = `                                    `;",
      },
    ];
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>(),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([]);
  });

  it("reports no default arm for default text held in string and template case labels of a real switch", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      { source: "switch (value) {", code: "switch (value) {" },
      { source: "case 'default: first': return 1;", code: "case '              ': return 1;" },
      { source: "case `default: second`: return 2;", code: "case `               `: return 2;" },
      { source: "}", code: "}" },
    ];
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>(),
    });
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
      { source: "switch (value) {", code: "switch (value) {" },
      {
        source:
          "  default:\t  abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrs  ",
        code: "  default:\t  abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrs  ",
      },
      {
        source:
          "  default:\t  abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrst  ",
        code: "  default:\t  abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrst  ",
      },
      { source: "}", code: "}" },
    ];
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>(),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet: "default: abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrs",
      },
      {
        check: ADDRESS,
        anchor: { line: 3, column: 0 },
        snippet:
          "default: abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrs…",
      },
    ]);
  });

  it("returns no findings for an explicit-case source", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      { source: "switch (value) {", code: "switch (value) {" },
      { source: "case 'a': return first;", code: "case ' ': return first;" },
      { source: "case 'b': return second;", code: "case ' ': return second;" },
      { source: "}", code: "}" },
    ];
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>(),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([]);
  });

  it("finds, from edition 2, the default arm after a case in braces, and no other clause, in a cut snippet", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi, parse } = loadedParsePort.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: secondEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>(),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const tree = parse({
      fileName: FILE,
      source:
        'switch (kind) {\n  case 1: {\n    stop({ default: 1 });\n  }\n  default: go("a state this screen has no answer for yet, so it shows the empty page");\n}',
    });
    const [statement] = tree.statements;
    assert.isDefined(statement);
    assert(syntaxApi.isSwitchStatement(statement));
    const [braced, fallback] = statement.caseBlock.clauses;
    assert.isDefined(braced);
    assert.isDefined(fallback);
    const createAnchor = vi.fn().mockReturnValue({ line: 5, column: 3 });
    const { readNode, readHits } = selected.value.createObservers({
      sourceFile: tree,
      createAnchor,
    });
    assert.isDefined(readNode);

    readNode({ node: braced });
    readNode({ node: fallback });

    const hits = readHits();

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 5, column: 3 },
        snippet:
          'default: go("a state this screen has no answer for yet, so it shows the empty pa…',
      },
    ]);
    expect(createAnchor).toHaveBeenCalledExactlyOnceWith({ position: 60 });
  });

  it("reads each binding at its own edition when both are listed", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const second = createEdition("2");
    assert(second.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi, parse } = loadedParsePort.value;
    const prepared = check.createPreparedCheck({
      bindings: [
        { ...BINDING, edition: first.value },
        { ...BINDING, address: "acme/switches#default-arm", edition: second.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>(),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const tree = parse({ fileName: FILE, source: "switch (kind) { default: go(); }" });
    const [statement] = tree.statements;
    assert.isDefined(statement);
    assert(syntaxApi.isSwitchStatement(statement));
    const [node] = statement.caseBlock.clauses;
    assert.isDefined(node);
    const { readNode, readHits } = selected.value.createObservers({
      sourceFile: tree,
      createAnchor: () => ({ line: 1, column: 17 }),
    });
    assert.isDefined(readNode);

    readNode({ node });

    const hits = readHits();

    const snippet = "switch (kind) { default: go(); }";
    expect(hits).toEqual([
      { check: "acme/switches#default-arm", anchor: { line: 1, column: 17 }, snippet },
      { check: ADDRESS, anchor: { line: 1, column: 0 }, snippet },
    ]);
  });

  it.each([
    {
      name: "an .mts source at edition 2",
      fileName: "src/state.mts",
      edition: "2",
      expected: {
        outcome: "ok",
        value: { kind: "syntax", createObservers: expect.any(Function) },
      },
    },
    {
      name: "an .mts source at edition 1",
      fileName: "src/state.mts",
      edition: "1",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
    {
      name: "a declaration file at edition 2",
      fileName: "src/state.d.ts",
      edition: "2",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
    {
      name: "a generated folder at edition 2",
      fileName: "dist/state.ts",
      edition: "2",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
  ] as const)("prepares $name", ({ fileName, edition, expected }) => {
    const file = repoPathSchema.parse(fileName);
    const written = createEdition(edition);
    assert(written.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: written.value }],
      repository: {
        files: [file],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const selected = prepared.value.createFileCheck({
      file,
      readText: vi.fn<WalkerFile["readText"]>(),
    });

    expect(selected).toEqual(expected);
  });

  it.each([
    {
      name: "all-depth exclusion",
      fileName: "src/node_modules/state.ts",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
    {
      name: "root-only exclusion",
      fileName: "vendor/state.ts",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
    {
      name: "nested root-only directory",
      fileName: "src/vendor/state.ts",
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "TSX source",
      fileName: "src/state.tsx",
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "test source",
      fileName: "src/state.test.ts",
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "declaration source",
      fileName: "src/state.d.ts",
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "physical script",
      fileName: "scripts/state.ts",
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "non-TypeScript candidate",
      fileName: "src/state.js",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
  ] as const)(
    "preserves composed source-family eligibility for $name without reading text",
    ({ fileName, expected }) => {
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const file = repoPathSchema.parse(fileName);
      const readText = vi.fn<WalkerFile["readText"]>();
      assert(loadedParsePort.outcome === "ok");
      const prepared = check.createPreparedCheck({
        bindings: [{ ...BINDING, edition: firstEdition.value }],
        repository: {
          files: [file],
          readPresence: vi.fn().mockReturnValue("present"),
          disk: EMPTY_DISK,
          testFiles: TEST_FILES,
          readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        },
        syntaxApi: loadedParsePort.value.syntaxApi,
      });
      assert(prepared.outcome === "ok");

      const selected = prepared.value.createFileCheck({ file, readText });

      expect(selected).toEqual(expected);
      expect(readText).not.toHaveBeenCalled();
    },
  );
});
