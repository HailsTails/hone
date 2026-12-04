import { assert, describe, expect, it, vi } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { repoPathOf } from "../../../../../domain/repository/repo-path-of.ts";
import { editionOf } from "../../../../../domain/rule-set/edition-of.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type {
  PieceHit,
  PreparedWalkerCheck,
  WalkerFile,
} from "../../runner/pieces/walker-piece.ts";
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

const observeHits = (request: { readonly source: string }): readonly PieceHit[] => {
  const selected = preparedFor({ file: FILE }).prepareFile({
    file: FILE,
    readText: vi.fn<WalkerFile["readText"]>(),
  });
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

describe("CD-8 switch default arms on code text", () => {
  it("compacts and caps a long finding snippet", () => {
    const source =
      "switch (selection) {\n  default:  process(customerReconciliationEntriesWaitingForTheNextScheduledBillingCycleAndManualReview);\n}";

    const hits = observeHits({ source });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet:
          "default: process(customerReconciliationEntriesWaitingForTheNextScheduledBillingC…",
      },
    ]);
  });

  it("reports ordered CRLF findings without reading text", () => {
    const prepared = preparedFor({ file: FILE });
    const readText = vi.fn<WalkerFile["readText"]>();
    const source = `${SWITCH} (first) {\r\ncase 'a': return 1;\r\n  ${DEFAULT}: first;\r\n}\r\n${SWITCH} (second) { ${DEFAULT}: second; }\r\n`;

    const selected = prepared.prepareFile({ file: FILE, readText });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const hits = selected.value
      .begin({
        sourceFile: SYNTAX_API.createSourceFile(FILE, source, SYNTAX_API.ScriptTarget.Latest, true),
        anchorAt: vi.fn(),
      })
      .finish();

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
    const source = `${DEFAULT}: before; ${SWITCH} (value) { ${DEFAULT}: twice; }\n${DEFAULT}: outside;\n${SWITCH} (outer) {\n{ }\n${DEFAULT}: premature miss;\n${SWITCH} (next) {\nobject.${DEFAULT}: ignore; my${DEFAULT}: ignore;\n${DEFAULT}: final; }\n`;

    const hits = observeHits({ source });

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
    const source = `// ${SWITCH} (ignored) { ${DEFAULT}: ignored; }\n/* ${SWITCH} (ignored) { ${DEFAULT}: ignored; } */\n/*\n * ${SWITCH} (ignored) { ${DEFAULT}: ignored; }\n */\n${SWITCH} (retained) {\n// }\n${DEFAULT}: still observed; }\n`;

    const hits = observeHits({ source });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 8, column: 0 },
        snippet: `${DEFAULT}: still observed; }`,
      },
    ]);
  });

  it("reports a real switch default followed by a comment on the same line", () => {
    const source = `${SWITCH} (value) { ${DEFAULT}: real; } // ${SWITCH} (other) { ${DEFAULT}: comment; }\n`;

    const hits = observeHits({ source });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `${SWITCH} (value) { ${DEFAULT}: real; } // ${SWITCH} (other) { ${DEFAULT}: comment; }`,
      },
    ]);
  });

  it("does not track a switch keyword split from its parenthesis across lines", () => {
    const source = `${SWITCH}\n(value) {\n${DEFAULT}: split miss;\n}\n`;

    const hits = observeHits({ source });

    expect(hits).toEqual([]);
  });

  it("reports no default arm for a switch and default inside a string literal", () => {
    const source = `const text = '${SWITCH} (value) { ${DEFAULT}: ignored; }';\n`;

    const hits = observeHits({ source });

    expect(hits).toEqual([]);
  });

  it("reports no default arm for a switch and default inside a template literal", () => {
    const source = `const text = \`${SWITCH} (value) { ${DEFAULT}: ignored; }\`;\n`;

    const hits = observeHits({ source });

    expect(hits).toEqual([]);
  });

  it("reports no default arm for default text held in string and template case labels of a real switch", () => {
    const source = `${SWITCH} (value) {\ncase '${DEFAULT}: first': return 1;\ncase \`${DEFAULT}: second\`: return 2;\n}\n`;

    const hits = observeHits({ source });

    expect(hits).toEqual([]);
  });

  it("collapses whole-line whitespace and truncates only above eighty characters", () => {
    const source = `${SWITCH} (value) {\r\n  ${DEFAULT}:\t  abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrs  \r\n  ${DEFAULT}:\t  abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrst  \r\n}\r\n`;

    const hits = observeHits({ source });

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
    const source = `${SWITCH} (value) {\ncase 'a': return first;\ncase 'b': return second;\n}\n`;

    const hits = observeHits({ source });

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
