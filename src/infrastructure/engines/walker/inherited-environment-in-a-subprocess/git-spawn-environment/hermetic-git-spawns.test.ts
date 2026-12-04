import { assert, describe, expect, it, vi } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { repoPathOf } from "../../../../../domain/repository/repo-path-of.ts";
import { editionOf } from "../../../../../domain/rule-set/edition-of.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import type { CodeLine } from "../../runner/pieces/code-text.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { PreparedWalkerCheck, WalkerFile } from "../../runner/pieces/walker-piece.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./hermetic-git-spawns.ts";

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

const FILE = repoPathOf("tests/git.test.ts");
const ADDRESS: CheckAddressText = "inherited-environment-in-a-subprocess#git-spawn-environment";
const SYNTAX_API = defaultParsePort.syntaxApi;
const GIT = "g" + "it";
const SPAWN = "spawn" + "Sync";
const LINE_COMMENT = "/" + "/";
const CLAUSE: CheckBinding = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-47",
  checkSettings: {},
  edition: editionOf("1"),
  settings: { module: "hermetic-git-spawns.ts" },
};

const preparedFor = (request: { readonly file: WalkerFile["file"] }): PreparedWalkerCheck => {
  const prepared = check.prepare({
    bindings: [CLAUSE],
    repository: {
      files: [request.file],
      exists: vi.fn().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: DEFAULT_TEST_FILES,
    },
    syntaxApi: SYNTAX_API,
  });
  assert(prepared.outcome === "ok");
  return prepared.value;
};

const prepareCodeLinesCheck = (request: { readonly readText?: WalkerFile["readText"] }) => {
  const { readText = vi.fn<WalkerFile["readText"]>() } = request;
  const selected = preparedFor({ file: FILE }).prepareFile({ file: FILE, readText });
  assert(selected.outcome === "ok");
  assert(selected.value.kind === "code-lines");
  return selected.value;
};

describe("CD-47 existing raw Git spawn guard", () => {
  it("returns ordered findings with full trimmed lines and one finding for multiple calls on a line", () => {
    const codeLines: readonly CodeLine[] = [
      {
        source: `  ${SPAWN}("${GIT}", ["status"]); ${SPAWN}("${GIT}", ["diff"]);  abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz  `,
        code: `  ${SPAWN}("   ", ["      "]); ${SPAWN}("   ", ["    "]);  abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz  `,
      },
      { source: "const fixed = 1;", code: "const fixed = 1;" },
      { source: `  execFile('${GIT}', ['status']);  `, code: "  execFile('   ', ['      ']);  " },
    ];
    const readText = vi.fn<WalkerFile["readText"]>();

    const hits = prepareCodeLinesCheck({ readText }).finish({ codeLines });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: `${SPAWN}("${GIT}", ["status"]); ${SPAWN}("${GIT}", ["diff"]);  abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz`,
      },
      {
        check: ADDRESS,
        anchor: { line: 3, column: 0 },
        snippet: `execFile('${GIT}', ['status']);`,
      },
    ]);
    expect(readText).not.toHaveBeenCalled();
  });

  it("accepts a recognized environment on the eighth line but not the ninth", () => {
    const blankLine: CodeLine = { source: "", code: "" };
    const codeLines: readonly CodeLine[] = [
      { source: `${SPAWN}("${GIT}", []);`, code: `${SPAWN}("   ", []);` },
      blankLine,
      blankLine,
      blankLine,
      blankLine,
      blankLine,
      blankLine,
      { source: "env: repository.environment", code: "env: repository.environment" },
      { source: `${SPAWN}("${GIT}", []);`, code: `${SPAWN}("   ", []);` },
      blankLine,
      blankLine,
      blankLine,
      blankLine,
      blankLine,
      blankLine,
      blankLine,
      { source: "env: repository.environment", code: "env: repository.environment" },
    ];

    const hits = prepareCodeLinesCheck({}).finish({ codeLines });

    expect(hits).toEqual([
      { check: ADDRESS, anchor: { line: 9, column: 0 }, snippet: `${SPAWN}("${GIT}", []);` },
    ]);
  });

  it.each([
    {
      name: "recognized nearby environment shape",
      suffixLines: [
        { source: "env: hermeticGitEnvironment({});", code: "env: hermeticGitEnvironment({});" },
      ],
      expected: [],
    },
    {
      name: "ambient override after the recognized shape",
      suffixLines: [
        { source: "env: hermeticGitEnvironment({});", code: "env: hermeticGitEnvironment({});" },
        { source: "env: process.env", code: "env: process.env" },
      ],
      expected: [
        { check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: `${SPAWN}("${GIT}", []);` },
      ],
    },
  ])("preserves the lexical environment approximation for $name", ({ suffixLines, expected }) => {
    const codeLines: readonly CodeLine[] = [
      { source: `${SPAWN}("${GIT}", []);`, code: `${SPAWN}("   ", []);` },
      ...suffixLines,
    ];

    const hits = prepareCodeLinesCheck({}).finish({ codeLines });

    expect(hits).toEqual(expected);
  });

  it("reports only a spawn that starts in code, skipping strings and comments, and keeps split-call, alias and nonliteral gaps", () => {
    const codeLines: readonly CodeLine[] = [
      {
        source: `const literal = "${SPAWN}('${GIT}', [])";`,
        code: `const literal = "${" ".repeat(20)}";`,
      },
      { source: `${LINE_COMMENT} exec("${GIT}", []);`, code: " ".repeat(19) },
      { source: `run("${GIT}", []);`, code: 'run("   ", []);' },
      { source: `${SPAWN}(`, code: `${SPAWN}(` },
      { source: `"${GIT}", []);`, code: '"   ", []);' },
      { source: `${SPAWN}("node", []);`, code: `${SPAWN}("    ", []);` },
      { source: `${SPAWN}(command, []);`, code: `${SPAWN}(command, []);` },
      { source: `execa(\`${GIT}\`, []);`, code: "execa(`   `, []);" },
    ];

    const hits = prepareCodeLinesCheck({}).finish({ codeLines });

    expect(hits).toEqual([
      { check: ADDRESS, anchor: { line: 8, column: 0 }, snippet: `execa(\`${GIT}\`, []);` },
    ]);
  });

  it("does not report a git spawn written inside a plain string literal", () => {
    const codeLines: readonly CodeLine[] = [
      {
        source: `const example = '${SPAWN}("${GIT}", [])';`,
        code: `const example = '${" ".repeat(20)}';`,
      },
    ];

    const hits = prepareCodeLinesCheck({}).finish({ codeLines });

    expect(hits).toEqual([]);
  });

  it("does not report a git spawn written inside template literal text", () => {
    const codeLines: readonly CodeLine[] = [
      { source: "const example = `", code: "const example = `" },
      { source: `${SPAWN}("${GIT}", [])`, code: " ".repeat(20) },
      { source: "`;", code: "`;" },
    ];

    const hits = prepareCodeLinesCheck({}).finish({ codeLines });

    expect(hits).toEqual([]);
  });

  it("reports nothing for an eligible clean file", () => {
    const codeLines: readonly CodeLine[] = [
      { source: "const fixed = 1;", code: "const fixed = 1;" },
    ];
    const readText = vi.fn<WalkerFile["readText"]>();

    const hits = prepareCodeLinesCheck({ readText }).finish({ codeLines });

    expect(hits).toEqual([]);
    expect(readText).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: "all-depth generated folder exclusion",
      fileName: "src/node_modules/git.test.ts",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
    {
      name: "JavaScript test",
      fileName: "src/git.test.js",
      expected: { outcome: "ok", value: { kind: "code-lines", finish: expect.any(Function) } },
    },
    {
      name: "TSX test",
      fileName: "src/git.test.tsx",
      expected: { outcome: "ok", value: { kind: "code-lines", finish: expect.any(Function) } },
    },
    {
      name: "ordinary source",
      fileName: "src/git.ts",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
    {
      name: "JavaScript spec",
      fileName: "src/git.spec.js",
      expected: { outcome: "ok", value: { kind: "code-lines", finish: expect.any(Function) } },
    },
    {
      name: "undeclared suffix",
      fileName: "src/git.check.ts",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
  ])("preserves the distinct test population for $name", ({ fileName, expected }) => {
    const file = repoPathSchema.parse(fileName);
    const readText = vi.fn<WalkerFile["readText"]>();

    const prepared = preparedFor({ file }).prepareFile({ file, readText });

    expect(prepared).toEqual(expected);
    expect(readText).not.toHaveBeenCalled();
  });
});

describe("the repository's declared test files", () => {
  it.each([
    { fileName: "src/order.spec.ts", kind: "code-lines" },
    { fileName: "src/__tests__/order.ts", kind: "code-lines" },
    { fileName: "src/order.test.ts", kind: "skipped" },
  ])("prepares $fileName as $kind under spec and __tests__", ({ fileName, kind }) => {
    const file = repoPathSchema.parse(fileName);
    const prepared = check.prepare({
      bindings: [CLAUSE],
      repository: {
        files: [file],
        exists: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: { suffixes: ["spec"], folders: ["__tests__"] },
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const readText = vi.fn<WalkerFile["readText"]>();

    const selected = prepared.value.prepareFile({ file, readText });

    expect(selected).toMatchObject({ outcome: "ok", value: { kind } });
  });
});
