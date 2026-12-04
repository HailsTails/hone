import { assert, describe, expect, it, vi } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { repoPathOf } from "../../../../../domain/repository/repo-path-of.ts";
import { editionOf } from "../../../../../domain/rule-set/edition-of.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import type { CodeLine } from "../../runner/pieces/code-text.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { PreparedWalkerCheck, WalkerFile } from "../../runner/pieces/walker-piece.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./switch-defaults.ts";

const EMPTY_DISK = textsDisk({ root: "/repo", texts: {} });
const loadedParsePort = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});
assert(loadedParsePort.outcome === "ok", "the typescript line loads from the development install");
assert(
  /^6\./.test(loadedParsePort.value.syntaxApi.version),
  `the typescript line runs TypeScript ${loadedParsePort.value.syntaxApi.version}`,
);
const defaultParsePort = loadedParsePort.value;

const FILE = repoPathOf("src/state.ts");
const ADDRESS: CheckAddressText = "default-on-a-closed-union#default-arm";
const SYNTAX_API = defaultParsePort.syntaxApi;
const SWITCH = "sw" + "itch";
const DEFAULT = "def" + "ault";
const CLAUSE: CheckBinding = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-8",
  checkSettings: {},
  edition: editionOf("1"),
  settings: { module: "switch-defaults.ts" },
};

const preparedFor = (request: { readonly file: WalkerFile["file"] }): PreparedWalkerCheck => {
  const prepared = check.prepare({
    bindings: [CLAUSE],
    repository: {
      files: [request.file],
      exists: vi.fn().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [] },
    },
    syntaxApi: SYNTAX_API,
  });
  assert(prepared.outcome === "ok");
  return prepared.value;
};

const beginPiece = (request: {
  readonly lines: readonly CodeLine[];
  readonly prepared?: PreparedWalkerCheck;
  readonly readText?: WalkerFile["readText"];
}) => {
  const { prepared = preparedFor({ file: FILE }), readText = vi.fn<WalkerFile["readText"]>() } =
    request;
  const selected = prepared.prepareFile({ file: FILE, readText });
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

describe("CD-8 switch default arms on code text", () => {
  it("compacts and caps a long finding snippet", () => {
    const lines: readonly CodeLine[] = [
      { source: "switch (selection) {", code: "switch (selection) {" },
      {
        source:
          "  default:  process(customerReconciliationEntriesWaitingForTheNextScheduledBillingCycleAndManualReview);",
        code: "  default:  process(customerReconciliationEntriesWaitingForTheNextScheduledBillingCycleAndManualReview);",
      },
      { source: "}", code: "}" },
    ];

    const hits = beginPiece({ lines }).finish();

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
    const prepared = preparedFor({ file: FILE });
    const readText = vi.fn<WalkerFile["readText"]>();
    const lines: readonly CodeLine[] = [
      { source: `${SWITCH} (first) {`, code: `${SWITCH} (first) {` },
      { source: "case 'a': return 1;", code: "case ' ': return 1;" },
      { source: `  ${DEFAULT}: first;`, code: `  ${DEFAULT}: first;` },
      { source: "}", code: "}" },
      {
        source: `${SWITCH} (second) { ${DEFAULT}: second; }`,
        code: `${SWITCH} (second) { ${DEFAULT}: second; }`,
      },
    ];

    const hits = beginPiece({ lines, prepared, readText }).finish();

    expect(hits).toEqual([
      { check: ADDRESS, anchor: { line: 3, column: 0 }, snippet: `${DEFAULT}: first;` },
      {
        check: ADDRESS,
        anchor: { line: 5, column: 0 },
        snippet: `${SWITCH} (second) { ${DEFAULT}: second; }`,
      },
    ]);
    expect(readText).not.toHaveBeenCalled();
    expect(prepared.finish()).toEqual({ outcome: "ok", value: [] });
  });

  it("preserves same-line opener ordering, one hit per line, numeric close depth and arm boundaries", () => {
    const lines: readonly CodeLine[] = [
      {
        source: `${DEFAULT}: before; ${SWITCH} (value) { ${DEFAULT}: twice; }`,
        code: `${DEFAULT}: before; ${SWITCH} (value) { ${DEFAULT}: twice; }`,
      },
      { source: `${DEFAULT}: outside;`, code: `${DEFAULT}: outside;` },
      { source: `${SWITCH} (outer) {`, code: `${SWITCH} (outer) {` },
      { source: "{ }", code: "{ }" },
      { source: `${DEFAULT}: premature miss;`, code: `${DEFAULT}: premature miss;` },
      { source: `${SWITCH} (next) {`, code: `${SWITCH} (next) {` },
      {
        source: `object.${DEFAULT}: ignore; my${DEFAULT}: ignore;`,
        code: `object.${DEFAULT}: ignore; my${DEFAULT}: ignore;`,
      },
      { source: `${DEFAULT}: final; }`, code: `${DEFAULT}: final; }` },
    ];

    const hits = beginPiece({ lines }).finish();

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `${DEFAULT}: before; ${SWITCH} (value) { ${DEFAULT}: twice; }`,
      },
      { check: ADDRESS, anchor: { line: 8, column: 0 }, snippet: `${DEFAULT}: final; }` },
    ]);
  });

  it("ignores switch and default text inside comments without changing depth", () => {
    const lines: readonly CodeLine[] = [
      { source: `// ${SWITCH} (ignored) { ${DEFAULT}: ignored; }`, code: " ".repeat(41) },
      { source: `/* ${SWITCH} (ignored) { ${DEFAULT}: ignored; } */`, code: " ".repeat(44) },
      { source: "/*", code: "  " },
      { source: ` * ${SWITCH} (ignored) { ${DEFAULT}: ignored; }`, code: " ".repeat(41) },
      { source: " */", code: "   " },
      { source: `${SWITCH} (retained) {`, code: `${SWITCH} (retained) {` },
      { source: "// }", code: "    " },
      { source: `${DEFAULT}: still observed; }`, code: `${DEFAULT}: still observed; }` },
    ];

    const hits = beginPiece({ lines }).finish();

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 8, column: 0 },
        snippet: `${DEFAULT}: still observed; }`,
      },
    ]);
  });

  it("reports a real switch default followed by a comment on the same line", () => {
    const lines: readonly CodeLine[] = [
      {
        source: `${SWITCH} (value) { ${DEFAULT}: real; } // ${SWITCH} (other) { ${DEFAULT}: comment; }`,
        code: `${SWITCH} (value) { ${DEFAULT}: real; } ${" ".repeat(39)}`,
      },
    ];

    const hits = beginPiece({ lines }).finish();

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `${SWITCH} (value) { ${DEFAULT}: real; } // ${SWITCH} (other) { ${DEFAULT}: comment; }`,
      },
    ]);
  });

  it("does not track a switch keyword split from its parenthesis across lines", () => {
    const lines: readonly CodeLine[] = [
      { source: SWITCH, code: SWITCH },
      { source: "(value) {", code: "(value) {" },
      { source: `${DEFAULT}: split miss;`, code: `${DEFAULT}: split miss;` },
      { source: "}", code: "}" },
    ];

    const hits = beginPiece({ lines }).finish();

    expect(hits).toEqual([]);
  });

  it("reports no default arm for a switch and default inside a string literal", () => {
    const lines: readonly CodeLine[] = [
      {
        source: `const text = '${SWITCH} (value) { ${DEFAULT}: ignored; }';`,
        code: `const text = '${" ".repeat(36)}';`,
      },
    ];

    const hits = beginPiece({ lines }).finish();

    expect(hits).toEqual([]);
  });

  it("reports no default arm for a switch and default inside a template literal", () => {
    const lines: readonly CodeLine[] = [
      {
        source: `const text = \`${SWITCH} (value) { ${DEFAULT}: ignored; }\`;`,
        code: `const text = \`${" ".repeat(36)}\`;`,
      },
    ];

    const hits = beginPiece({ lines }).finish();

    expect(hits).toEqual([]);
  });

  it("reports no default arm for default text held in string and template case labels of a real switch", () => {
    const lines: readonly CodeLine[] = [
      { source: `${SWITCH} (value) {`, code: `${SWITCH} (value) {` },
      {
        source: `case '${DEFAULT}: first': return 1;`,
        code: `case '${" ".repeat(14)}': return 1;`,
      },
      {
        source: `case \`${DEFAULT}: second\`: return 2;`,
        code: `case \`${" ".repeat(15)}\`: return 2;`,
      },
      { source: "}", code: "}" },
    ];

    const hits = beginPiece({ lines }).finish();

    expect(hits).toEqual([]);
  });

  it("collapses whole-line whitespace and truncates only above eighty characters", () => {
    const lines: readonly CodeLine[] = [
      { source: `${SWITCH} (value) {`, code: `${SWITCH} (value) {` },
      {
        source: `  ${DEFAULT}:\t  abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrs  `,
        code: `  ${DEFAULT}:\t  abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrs  `,
      },
      {
        source: `  ${DEFAULT}:\t  abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrst  `,
        code: `  ${DEFAULT}:\t  abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrst  `,
      },
      { source: "}", code: "}" },
    ];

    const hits = beginPiece({ lines }).finish();

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet: `${DEFAULT}: abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrs`,
      },
      {
        check: ADDRESS,
        anchor: { line: 3, column: 0 },
        snippet: `${DEFAULT}: abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrs…`,
      },
    ]);
  });

  it("returns no findings for an explicit-case source", () => {
    const lines: readonly CodeLine[] = [
      { source: `${SWITCH} (value) {`, code: `${SWITCH} (value) {` },
      { source: "case 'a': return first;", code: "case ' ': return first;" },
      { source: "case 'b': return second;", code: "case ' ': return second;" },
      { source: "}", code: "}" },
    ];

    const hits = beginPiece({ lines }).finish();

    expect(hits).toEqual([]);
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
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "TSX source",
      fileName: "src/state.tsx",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "test source",
      fileName: "src/state.test.ts",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "declaration source",
      fileName: "src/state.d.ts",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "physical script",
      fileName: "scripts/state.ts",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "non-TypeScript candidate",
      fileName: "src/state.js",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
  ])(
    "preserves composed source-family eligibility for $name without reading text",
    ({ fileName, expected }) => {
      const file = repoPathSchema.parse(fileName);
      const readText = vi.fn<WalkerFile["readText"]>();

      const selected = preparedFor({ file }).prepareFile({ file, readText });

      expect(selected).toEqual(expected);
      expect(readText).not.toHaveBeenCalled();
    },
  );
});
