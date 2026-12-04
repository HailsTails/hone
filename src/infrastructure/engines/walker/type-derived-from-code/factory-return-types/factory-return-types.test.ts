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
import { check } from "./factory-return-types.ts";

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

const FILE = repoPathOf("src/profile.ts");
const ADDRESS: CheckAddressText = "type-derived-from-code#factory-return-types";
const SYNTAX_API = defaultParsePort.syntaxApi;
const TYPE_QUERY = "Return" + "Type";
const CLAUSE: CheckBinding = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-7a",
  checkSettings: {},
  edition: editionOf("1"),
  settings: { module: "factory-return-types.ts" },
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

describe("CD-7a factory-type query check on code text", () => {
  it("compacts and caps a long finding snippet", () => {
    const source = `  type Result =  ${TYPE_QUERY}<typeof customerReconciliationEntriesWaitingForTheNextScheduledBillingCycleAndManualReview>;`;

    const hits = observeHits({ source });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `type Result = ${TYPE_QUERY}<typeof customerReconciliationEntriesWaitingForTheNextSc…`,
      },
    ]);
  });

  it("reports ordered CRLF line findings without reading text", () => {
    const prepared = preparedFor({ file: FILE });
    const readText = vi.fn<WalkerFile["readText"]>();
    const source = `type First = ${TYPE_QUERY}<typeof createFirst>;\r\ntype Second = OwnedSecond;\r\ntype Third = ${TYPE_QUERY}<typeof createThird>;\r\n`;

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
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `type First = ${TYPE_QUERY}<typeof createFirst>;`,
      },
      {
        check: ADDRESS,
        anchor: { line: 3, column: 0 },
        snippet: `type Third = ${TYPE_QUERY}<typeof createThird>;`,
      },
    ]);
    expect(readText).not.toHaveBeenCalled();
    expect(prepared.finish()).toEqual({ outcome: "ok", value: [] });
  });

  it("reports one hit per line and ignores partial matches, comments, strings and owned types", () => {
    const source = `const literal = '${TYPE_QUERY}<typeof create>';\nconst stable = 1; // ${TYPE_QUERY}<typeof create>\ntype Twice = [${TYPE_QUERY}<typeof first>, ${TYPE_QUERY}<typeof second>];\ntype Unclosed = ${TYPE_QUERY}<typeof factory;\ntype Split = ${TYPE_QUERY}<\ntypeof factory>;\n// ${TYPE_QUERY}<typeof ignored>\n/* ${TYPE_QUERY}<typeof ignored> */\n/*\n * ${TYPE_QUERY}<typeof ignored>\n */\ntype Owned = FactoryResult;\ntype Indexed = FactoryOutput['member'];\ntype Runtime = typeof factory;\n`;

    const hits = observeHits({ source });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 3, column: 0 },
        snippet: `type Twice = [${TYPE_QUERY}<typeof first>, ${TYPE_QUERY}<typeof second>];`,
      },
      {
        check: ADDRESS,
        anchor: { line: 4, column: 0 },
        snippet: `type Unclosed = ${TYPE_QUERY}<typeof factory;`,
      },
    ]);
  });

  it("reports a real query followed by a comment on the same line", () => {
    const source = `type Stable = ${TYPE_QUERY}<typeof create>; // ${TYPE_QUERY}<typeof create>\n`;

    const hits = observeHits({ source });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `type Stable = ${TYPE_QUERY}<typeof create>; // ${TYPE_QUERY}<typeof create>`,
      },
    ]);
  });

  it("reports no query written inside a plain string literal", () => {
    const source = `const text = '${TYPE_QUERY}<typeof create>';\n`;

    const hits = observeHits({ source });

    expect(hits).toEqual([]);
  });

  it("reports no query written inside a template literal", () => {
    const source = `const text = \`${TYPE_QUERY}<typeof create>\`;\n`;

    const hits = observeHits({ source });

    expect(hits).toEqual([]);
  });

  it("collapses line whitespace and adds ellipsis only above eighty characters", () => {
    const source = `  type\t  Profile = ${TYPE_QUERY}<typeof factory>;  //   abcdefghijklmnopqrstuvwxyzabcdefgh   \r\n  type\t  Profile = ${TYPE_QUERY}<typeof factory>;  //   abcdefghijklmnopqrstuvwxyzabcdefghz   \r\n`;

    const hits = observeHits({ source });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `type Profile = ${TYPE_QUERY}<typeof factory>; // abcdefghijklmnopqrstuvwxyzabcdefgh`,
      },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet: `type Profile = ${TYPE_QUERY}<typeof factory>; // abcdefghijklmnopqrstuvwxyzabcdefgh…`,
      },
    ]);
  });

  it.each([
    {
      name: "all-depth exclusion",
      fileName: "src/node_modules/profile.ts",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
    {
      name: "root-only exclusion",
      fileName: "vendor/profile.ts",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
    {
      name: "nested root-only directory",
      fileName: "src/vendor/profile.ts",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "TSX source",
      fileName: "src/profile.tsx",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "test source",
      fileName: "src/profile.test.ts",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "declaration source",
      fileName: "src/profile.d.ts",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "physical script",
      fileName: "scripts/profile.ts",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "non-TypeScript candidate",
      fileName: "src/profile.md",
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
