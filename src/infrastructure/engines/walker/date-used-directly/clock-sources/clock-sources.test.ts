import { assert, describe, expect, it, vi } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { repoPathOf } from "../../../../../domain/repository/repo-path-of.ts";
import { editionOf } from "../../../../../domain/rule-set/edition-of.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import type { CodeLine } from "../../runner/pieces/code-text.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { WalkerFile } from "../../runner/pieces/walker-piece.ts";
import { defaultTypeScriptModules } from "../../runner/toolchain/typescript-parse.ts";
import { check } from "./clock-sources.ts";

const EMPTY_DISK = textsDisk({ root: "/repo", texts: {} });

const FILE = repoPathOf("src/clock-source.ts");
const ADDRESS: CheckAddressText = "date-used-directly#clock-sources";
const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();
const DATE_NOW = "Date" + ".now()";
const NEW_DATE = "new" + " Date";
const LINE_COMMENT = "/" + "/";
const BLOCK_OPEN = "/" + "*";
const BLOCK_CLOSE = "*" + "/";
const PERFORMANCE_NOW = "performance" + ".now()";
const HRTIME = "process" + ".hrtime";
const SET_TIMEOUT = "set" + "Timeout";
const SET_INTERVAL = "set" + "Interval";
const SET_IMMEDIATE = "set" + "Immediate";
const CLAUSE: CheckBinding = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-17",
  checkSettings: {},
  edition: editionOf("1"),
  settings: { module: "clock-sources.ts" },
};
const EDITION_TWO_CLAUSE: CheckBinding = { ...CLAUSE, edition: editionOf("2") };

const createSelection = (request: {
  readonly file: WalkerFile["file"];
  readonly binding: CheckBinding;
}) => {
  const preparing = check.prepare({
    bindings: [request.binding],
    repository: {
      files: [request.file],
      exists: vi.fn().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [] },
    },
    syntaxApi: SYNTAX_API,
  });
  assert(preparing.outcome === "ok");
  const readText = vi.fn<WalkerFile["readText"]>();
  const selected = preparing.value.prepareFile({ file: request.file, readText });
  return { selected, readText };
};

const beginPiece = (request: {
  readonly lines: readonly CodeLine[];
  readonly binding: CheckBinding;
}) => {
  const { selected } = createSelection({ file: FILE, binding: request.binding });
  assert(selected.outcome === "ok");
  assert(selected.value.kind === "syntax");
  return selected.value.begin({
    sourceFile: SYNTAX_API.createSourceFile(
      FILE,
      request.lines.map((line) => line.source).join("\n"),
      SYNTAX_API.ScriptTarget.Latest,
      true,
    ),
    anchorAt: vi.fn(),
    readCodeLines: () => request.lines,
  });
};

describe("CD-17 clock observations on code text", () => {
  it("returns all line findings in order with one hit per line and full uncollapsed snippets", () => {
    const lines: readonly CodeLine[] = [
      {
        source: `  const first = ${NEW_DATE}().getTime();`,
        code: `  const first = ${NEW_DATE}().getTime();`,
      },
      { source: `  ${DATE_NOW}; ${NEW_DATE}();`, code: `  ${DATE_NOW}; ${NEW_DATE}();` },
      {
        source: `  const description = "abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz";   ${DATE_NOW};  `,
        code: `  const description = "${" ".repeat(78)}";   ${DATE_NOW};  `,
      },
    ];

    const hits = beginPiece({ lines, binding: CLAUSE }).finish();

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `const first = ${NEW_DATE}().getTime();`,
      },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet: `${DATE_NOW}; ${NEW_DATE}();`,
      },
      {
        check: ADDRESS,
        anchor: { line: 3, column: 0 },
        snippet: `const description = "abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz";   ${DATE_NOW};`,
      },
    ]);
  });

  it("reports construction without parentheses and does not read comment or string contents as code", () => {
    const lines: readonly CodeLine[] = [
      { source: `${LINE_COMMENT} ${DATE_NOW}`, code: "             " },
      { source: `const literal = "${NEW_DATE}";`, code: `const literal = "        ";` },
      { source: `const constructor = ${NEW_DATE};`, code: `const constructor = ${NEW_DATE};` },
      { source: `${BLOCK_OPEN} ${DATE_NOW} ${BLOCK_CLOSE}`, code: "                " },
    ];

    const hits = beginPiece({ lines, binding: CLAUSE }).finish();

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 3, column: 0 },
        snippet: `const constructor = ${NEW_DATE};`,
      },
    ]);
  });

  it("does not report a clock read written inside a plain string literal", () => {
    const lines: readonly CodeLine[] = [
      { source: `const note = "${DATE_NOW}";`, code: `const note = "          ";` },
      { source: `const quoted = '${NEW_DATE}()';`, code: `const quoted = '          ';` },
    ];

    const hits = beginPiece({ lines, binding: CLAUSE }).finish();

    expect(hits).toEqual([]);
  });

  it("does not report a clock read written inside template literal text", () => {
    const lines: readonly CodeLine[] = [
      { source: `const plain = \`${DATE_NOW}\`;`, code: `const plain = \`          \`;` },
      {
        source: `const around = \`at \${label} ${NEW_DATE}() done\`;`,
        code: `const around = \`   \${label}                \`;`,
      },
    ];

    const hits = beginPiece({ lines, binding: CLAUSE }).finish();

    expect(hits).toEqual([]);
  });

  it("still reports a clock read inside a template substitution", () => {
    const lines: readonly CodeLine[] = [
      {
        source: `const stamped = \`at \${${DATE_NOW}} done\`;`,
        code: `const stamped = \`   \${${DATE_NOW}}     \`;`,
      },
    ];

    const hits = beginPiece({ lines, binding: CLAUSE }).finish();

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `const stamped = \`at \${${DATE_NOW}} done\`;`,
      },
    ]);
  });

  it("keeps exact-spelling gaps and accepts an injected clock", () => {
    const lines: readonly CodeLine[] = [
      { source: "Date.now ( );", code: "Date.now ( );" },
      { source: "new\tDate();", code: "new\tDate();" },
      { source: "Date();", code: "Date();" },
      { source: `${PERFORMANCE_NOW};`, code: `${PERFORMANCE_NOW};` },
      { source: "clock.now();", code: "clock.now();" },
    ];

    const hits = beginPiece({ lines, binding: CLAUSE }).finish();

    expect(hits).toEqual([]);
  });

  it("at edition 2 reports each line that reads or waits on the current time", () => {
    const lines: readonly CodeLine[] = [
      {
        source: `const startedAt = ${PERFORMANCE_NOW};`,
        code: `const startedAt = ${PERFORMANCE_NOW};`,
      },
      { source: `const high = ${HRTIME}.bigint();`, code: `const high = ${HRTIME}.bigint();` },
      { source: `${SET_TIMEOUT}(done, 10);`, code: `${SET_TIMEOUT}(done, 10);` },
      {
        source: `const ticker = ${SET_INTERVAL}(tick, 10);`,
        code: `const ticker = ${SET_INTERVAL}(tick, 10);`,
      },
      { source: `${SET_IMMEDIATE}(done);`, code: `${SET_IMMEDIATE}(done);` },
      {
        source: `const stampedAt = ${NEW_DATE}();`,
        code: `const stampedAt = ${NEW_DATE}();`,
      },
      { source: `const bare = ${NEW_DATE};`, code: `const bare = ${NEW_DATE};` },
    ];

    const hits = beginPiece({ lines, binding: EDITION_TWO_CLAUSE }).finish();

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `const startedAt = ${PERFORMANCE_NOW};`,
      },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet: `const high = ${HRTIME}.bigint();`,
      },
      { check: ADDRESS, anchor: { line: 3, column: 0 }, snippet: `${SET_TIMEOUT}(done, 10);` },
      {
        check: ADDRESS,
        anchor: { line: 4, column: 0 },
        snippet: `const ticker = ${SET_INTERVAL}(tick, 10);`,
      },
      { check: ADDRESS, anchor: { line: 5, column: 0 }, snippet: `${SET_IMMEDIATE}(done);` },
      {
        check: ADDRESS,
        anchor: { line: 6, column: 0 },
        snippet: `const stampedAt = ${NEW_DATE}();`,
      },
      { check: ADDRESS, anchor: { line: 7, column: 0 }, snippet: `const bare = ${NEW_DATE};` },
    ]);
  });

  it("at edition 2 leaves a Date built from a value, a parsed date and a timer on a receiver", () => {
    const lines: readonly CodeLine[] = [
      {
        source: `const parsed = ${NEW_DATE}(request.text);`,
        code: `const parsed = ${NEW_DATE}(request.text);`,
      },
      {
        source: `const spaced = ${NEW_DATE}( stamp );`,
        code: `const spaced = ${NEW_DATE}( stamp );`,
      },
      {
        source: "const read = Date.parse(request.text);",
        code: "const read = Date.parse(request.text);",
      },
      { source: `socket.${SET_TIMEOUT}(1000);`, code: `socket.${SET_TIMEOUT}(1000);` },
    ];

    const hits = beginPiece({ lines, binding: EDITION_TWO_CLAUSE }).finish();

    expect(hits).toEqual([]);
  });

  it("at edition 2 leaves a timer name written straight before a colon, as a member or a key", () => {
    const lines: readonly CodeLine[] = [
      {
        source: `  readonly ${SET_TIMEOUT}: (run: () => void, wait: number) => void;`,
        code: `  readonly ${SET_TIMEOUT}: (run: () => void, wait: number) => void;`,
      },
      {
        source: `  readonly ${SET_INTERVAL}?: (run: () => void, wait: number) => void;`,
        code: `  readonly ${SET_INTERVAL}?: (run: () => void, wait: number) => void;`,
      },
      {
        source: `  ${SET_IMMEDIATE}: (run) => queue.push(run),`,
        code: `  ${SET_IMMEDIATE}: (run) => queue.push(run),`,
      },
    ];

    const hits = beginPiece({ lines, binding: EDITION_TWO_CLAUSE }).finish();

    expect(hits).toEqual([]);
  });

  it("at edition 2 still reports a timer name used as a reference, a shorthand key, an import or a ternary branch", () => {
    const lines: readonly CodeLine[] = [
      { source: `const later = ${SET_TIMEOUT};`, code: `const later = ${SET_TIMEOUT};` },
      {
        source: `const ports = { ${SET_INTERVAL} };`,
        code: `const ports = { ${SET_INTERVAL} };`,
      },
      {
        source: `import { ${SET_IMMEDIATE} } from "node:timers";`,
        code: `import { ${SET_IMMEDIATE} } from "           ";`,
      },
      {
        source: `const wait = ready ? ${SET_TIMEOUT} : skip;`,
        code: `const wait = ready ? ${SET_TIMEOUT} : skip;`,
      },
      {
        source: `const other = ready ? skip : ${SET_TIMEOUT};`,
        code: `const other = ready ? skip : ${SET_TIMEOUT};`,
      },
    ];

    const hits = beginPiece({ lines, binding: EDITION_TWO_CLAUSE }).finish();

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `const later = ${SET_TIMEOUT};`,
      },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet: `const ports = { ${SET_INTERVAL} };`,
      },
      {
        check: ADDRESS,
        anchor: { line: 3, column: 0 },
        snippet: `import { ${SET_IMMEDIATE} } from "node:timers";`,
      },
      {
        check: ADDRESS,
        anchor: { line: 4, column: 0 },
        snippet: `const wait = ready ? ${SET_TIMEOUT} : skip;`,
      },
      {
        check: ADDRESS,
        anchor: { line: 5, column: 0 },
        snippet: `const other = ready ? skip : ${SET_TIMEOUT};`,
      },
    ]);
  });

  it("at edition 1 still reports a Date built from a value and leaves the other clock reads", () => {
    const lines: readonly CodeLine[] = [
      {
        source: `const parsed = ${NEW_DATE}(request.text);`,
        code: `const parsed = ${NEW_DATE}(request.text);`,
      },
      {
        source: `const startedAt = ${PERFORMANCE_NOW};`,
        code: `const startedAt = ${PERFORMANCE_NOW};`,
      },
      { source: `${SET_TIMEOUT}(done, 10);`, code: `${SET_TIMEOUT}(done, 10);` },
    ];

    const hits = beginPiece({ lines, binding: CLAUSE }).finish();

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `const parsed = ${NEW_DATE}(request.text);`,
      },
    ]);
  });

  it("never reads the file text itself for an eligible file", () => {
    const binding = CLAUSE;

    const { selected, readText } = createSelection({ file: FILE, binding });

    expect(selected).toEqual({
      outcome: "ok",
      value: { kind: "syntax", begin: expect.any(Function) },
    });
    expect(readText).not.toHaveBeenCalled();
  });

  it.each([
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
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "ordinary TSX source",
      fileName: "src/Clock.tsx",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "test source",
      fileName: "src/clock.test.ts",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "declaration source",
      fileName: "src/clock.d.ts",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "physical script member",
      fileName: "scripts/clock.ts",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "non-TypeScript union input",
      fileName: "src/clock.js",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
  ])("preserves exact source membership for $name", ({ fileName, expected }) => {
    const file = repoPathSchema.parse(fileName);

    const { selected, readText } = createSelection({ file, binding: CLAUSE });

    expect(selected).toEqual(expected);
    expect(readText).not.toHaveBeenCalled();
  });
});
