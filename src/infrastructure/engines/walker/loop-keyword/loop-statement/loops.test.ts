import { assert, describe, expect, it, vi } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { repoPathOf } from "../../../../../domain/repository/repo-path-of.ts";
import { editionOf } from "../../../../../domain/rule-set/edition-of.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { WalkerFile } from "../../runner/pieces/walker-piece.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./loops.ts";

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

const FILE = repoPathOf("src/items.ts");
const ADDRESS: CheckAddressText = "loop-keyword#loop-statement";
const SYNTAX_API = defaultParsePort.syntaxApi;
const FOR = "f" + "or";
const WHILE = "wh" + "ile";
const SWITCH = "sw" + "itch";
const DEFAULT = "def" + "ault";
const LINE_COMMENT = "/" + "/";
const BLOCK_OPEN = "/" + "*";
const BLOCK_CLOSE = "*" + "/";
const CLAUSE: CheckBinding = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-15",
  checkSettings: {},
  edition: editionOf("1"),
  settings: { module: "loops.ts" },
};

const selectionFor = (request: { readonly file: WalkerFile["file"] }) => {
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
  const readText = vi.fn<WalkerFile["readText"]>();
  const selected = prepared.value.prepareFile({ file: request.file, readText });
  return { selected, readText };
};

const hitsFor = (request: { readonly source: string }) => {
  const { selected } = selectionFor({ file: FILE });
  assert(selected.outcome === "ok");
  assert(selected.value.kind === "syntax");
  return selected.value
    .begin({
      sourceFile: SYNTAX_API.createSourceFile(
        FILE,
        request.source,
        SYNTAX_API.ScriptTarget.Latest,
        true,
      ),
      anchorAt: vi.fn(),
    })
    .finish();
};

describe("CD-15 loop observations on code text and counted-for redirect", () => {
  it("compacts and caps a long finding snippet", () => {
    const source =
      "  for  (const entry of customerReconciliationEntriesWaitingForTheNextScheduledBillingCycleAndManualReview) visit(entry);";

    const hits = hitsFor({ source });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet:
          "for (const entry of customerReconciliationEntriesWaitingForTheNextScheduledBilli…",
      },
    ]);
  });

  it("reports all ordered CRLF findings under selected CD15 without reading the file text", () => {
    const source = `${FOR} (const item of items) consume(item);\r\n${FOR} await (const chunk of stream) consume(chunk);\r\n${FOR} (let index = 0; index < size; index++) consume(index);\r\n${WHILE} (ready) consume();\r\ndo consume(); ${WHILE} (ready);\r\n`;
    const { readText } = selectionFor({ file: FILE });

    const hits = hitsFor({ source });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `${FOR} (const item of items) consume(item);`,
      },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet: `${FOR} await (const chunk of stream) consume(chunk);`,
      },
      {
        check: ADDRESS,
        anchor: { line: 3, column: 0 },
        snippet: `${FOR} (let index = 0; index < size; index++) consume(index);`,
      },
      {
        check: ADDRESS,
        anchor: { line: 4, column: 0 },
        snippet: `${WHILE} (ready) consume();`,
      },
      {
        check: ADDRESS,
        anchor: { line: 5, column: 0 },
        snippet: `do consume(); ${WHILE} (ready);`,
      },
    ]);
    expect(readText).not.toHaveBeenCalled();
  });

  it("retains every matching kind on one line and one finding for repeated instances of the same kind", () => {
    const source = `${FOR} (x of xs); ${FOR} (i=0;i<n;i++); ${WHILE} (ready);\n${FOR} (x of xs); ${FOR} (y of ys);\n`;

    const hits = hitsFor({ source });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `${FOR} (x of xs); ${FOR} (i=0;i<n;i++); ${WHILE} (ready);`,
      },
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `${FOR} (x of xs); ${FOR} (i=0;i<n;i++); ${WHILE} (ready);`,
      },
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `${FOR} (x of xs); ${FOR} (i=0;i<n;i++); ${WHILE} (ready);`,
      },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet: `${FOR} (x of xs); ${FOR} (y of ys);`,
      },
    ]);
  });

  it("does not read literal or comment contents as code and ignores unsupported header gaps without cross-rule findings", () => {
    const source = `const literal = '${WHILE} (ready)';\nconst stable = 1; ${LINE_COMMENT} ${FOR} (i=0;i<n;i++);\n  ${LINE_COMMENT} ${WHILE} (ignored)\n ${BLOCK_OPEN} ${FOR} (item of ignored)\n * ${FOR} (i=0;i<n;i++);\n ${BLOCK_CLOSE}\n${FOR} (const key in record) consume(key);\n${FOR} (const item\nof items) consume(item);\n${FOR} (const [item = load()] of items) consume(item);\n${FOR} (let index = 0; ready(index); index++) consume(index);\n${FOR} await (i=0;i<n;i++);\n${SWITCH} (value) { ${DEFAULT}: otherRule; }\n`;

    const hits = hitsFor({ source });

    expect(hits).toEqual([]);
  });

  it("does not report a loop written inside a plain string literal", () => {
    const source = `const text = "${WHILE} (ready) consume();";\nconst other = '${FOR} (const item of items) consume(item);';\n`;

    const hits = hitsFor({ source });

    expect(hits).toEqual([]);
  });

  it("does not report a loop written inside template literal text", () => {
    const source = `const plain = \`${WHILE} (ready) consume();\`;\nconst around = \`run \${label} ${FOR} (const item of items) consume(item); end\`;\n`;

    const hits = hitsFor({ source });

    expect(hits).toEqual([]);
  });

  it("collapses whole-line whitespace and truncates only above eighty characters", () => {
    const source = `  ${WHILE}\t (ready)   { }   abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghij  \r\n  ${WHILE}\t (ready)   { }   abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijk  \r\n`;

    const hits = hitsFor({ source });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `${WHILE} (ready) { } abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghij`,
      },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet: `${WHILE} (ready) { } abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghij…`,
      },
    ]);
  });

  it("returns no findings for an observed clean transformation", () => {
    const source = "const doubled = items.map(item => item * 2);";

    const hits = hitsFor({ source });

    expect(hits).toEqual([]);
  });

  it("never reads the file text itself for an eligible file", () => {
    const file = FILE;

    const { selected, readText } = selectionFor({ file });

    expect(selected).toEqual({
      outcome: "ok",
      value: { kind: "syntax", begin: expect.any(Function) },
    });
    expect(readText).not.toHaveBeenCalled();
  });

  it.each([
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
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "TSX source",
      fileName: "src/items.tsx",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "test source",
      fileName: "src/items.test.ts",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "declaration source",
      fileName: "src/items.d.ts",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "physical script",
      fileName: "scripts/items.ts",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "non-TypeScript candidate",
      fileName: "src/items.js",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
  ])("preserves composed source-family eligibility for $name", ({ fileName, expected }) => {
    const file = repoPathSchema.parse(fileName);

    const { selected, readText } = selectionFor({ file });

    expect(selected).toEqual(expected);
    expect(readText).not.toHaveBeenCalled();
  });
});
