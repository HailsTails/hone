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

describe("CD-7a factory-type query check on code text", () => {
  it("compacts and caps a long finding snippet", () => {
    const lines: readonly CodeLine[] = [
      {
        source: `  type Result =  ${TYPE_QUERY}<typeof customerReconciliationEntriesWaitingForTheNextScheduledBillingCycleAndManualReview>;`,
        code: `  type Result =  ${TYPE_QUERY}<typeof customerReconciliationEntriesWaitingForTheNextScheduledBillingCycleAndManualReview>;`,
      },
    ];

    const hits = beginPiece({ lines }).finish();

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `type Result = ${TYPE_QUERY}<typeof customerReconciliationEntriesWaitingForTheNextSc…`,
      },
    ]);
  });

  it("reports ordered line findings without reading text", () => {
    const prepared = preparedFor({ file: FILE });
    const readText = vi.fn<WalkerFile["readText"]>();
    const lines: readonly CodeLine[] = [
      {
        source: `type First = ${TYPE_QUERY}<typeof createFirst>;`,
        code: `type First = ${TYPE_QUERY}<typeof createFirst>;`,
      },
      { source: "type Second = OwnedSecond;", code: "type Second = OwnedSecond;" },
      {
        source: `type Third = ${TYPE_QUERY}<typeof createThird>;`,
        code: `type Third = ${TYPE_QUERY}<typeof createThird>;`,
      },
    ];

    const hits = beginPiece({ lines, prepared, readText }).finish();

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
    const lines: readonly CodeLine[] = [
      {
        source: `const literal = '${TYPE_QUERY}<typeof create>';`,
        code: `const literal = '${" ".repeat(25)}';`,
      },
      {
        source: `const stable = 1; // ${TYPE_QUERY}<typeof create>`,
        code: `const stable = 1; ${" ".repeat(28)}`,
      },
      {
        source: `type Twice = [${TYPE_QUERY}<typeof first>, ${TYPE_QUERY}<typeof second>];`,
        code: `type Twice = [${TYPE_QUERY}<typeof first>, ${TYPE_QUERY}<typeof second>];`,
      },
      {
        source: `type Unclosed = ${TYPE_QUERY}<typeof factory;`,
        code: `type Unclosed = ${TYPE_QUERY}<typeof factory;`,
      },
      { source: `type Split = ${TYPE_QUERY}<`, code: `type Split = ${TYPE_QUERY}<` },
      { source: "typeof factory>;", code: "typeof factory>;" },
      { source: `// ${TYPE_QUERY}<typeof ignored>`, code: " ".repeat(29) },
      { source: `/* ${TYPE_QUERY}<typeof ignored> */`, code: " ".repeat(32) },
      { source: "/*", code: "  " },
      { source: ` * ${TYPE_QUERY}<typeof ignored>`, code: " ".repeat(29) },
      { source: " */", code: "   " },
      { source: "type Owned = FactoryResult;", code: "type Owned = FactoryResult;" },
      {
        source: "type Indexed = FactoryOutput['member'];",
        code: `type Indexed = FactoryOutput['${" ".repeat(6)}'];`,
      },
      { source: "type Runtime = typeof factory;", code: "type Runtime = typeof factory;" },
    ];

    const hits = beginPiece({ lines }).finish();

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
    const lines: readonly CodeLine[] = [
      {
        source: `type Stable = ${TYPE_QUERY}<typeof create>; // ${TYPE_QUERY}<typeof create>`,
        code: `type Stable = ${TYPE_QUERY}<typeof create>; ${" ".repeat(28)}`,
      },
    ];

    const hits = beginPiece({ lines }).finish();

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `type Stable = ${TYPE_QUERY}<typeof create>; // ${TYPE_QUERY}<typeof create>`,
      },
    ]);
  });

  it("reports no query written inside a plain string literal", () => {
    const lines: readonly CodeLine[] = [
      {
        source: `const text = '${TYPE_QUERY}<typeof create>';`,
        code: `const text = '${" ".repeat(25)}';`,
      },
    ];

    const hits = beginPiece({ lines }).finish();

    expect(hits).toEqual([]);
  });

  it("reports no query written inside a template literal", () => {
    const lines: readonly CodeLine[] = [
      {
        source: `const text = \`${TYPE_QUERY}<typeof create>\`;`,
        code: `const text = \`${" ".repeat(25)}\`;`,
      },
    ];

    const hits = beginPiece({ lines }).finish();

    expect(hits).toEqual([]);
  });

  it("collapses line whitespace and adds ellipsis only above eighty characters", () => {
    const lines: readonly CodeLine[] = [
      {
        source: `  type\t  Profile = ${TYPE_QUERY}<typeof factory>;  //   abcdefghijklmnopqrstuvwxyzabcdefgh   `,
        code: `  type\t  Profile = ${TYPE_QUERY}<typeof factory>;  ${" ".repeat(42)}`,
      },
      {
        source: `  type\t  Profile = ${TYPE_QUERY}<typeof factory>;  //   abcdefghijklmnopqrstuvwxyzabcdefghz   `,
        code: `  type\t  Profile = ${TYPE_QUERY}<typeof factory>;  ${" ".repeat(43)}`,
      },
    ];

    const hits = beginPiece({ lines }).finish();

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
