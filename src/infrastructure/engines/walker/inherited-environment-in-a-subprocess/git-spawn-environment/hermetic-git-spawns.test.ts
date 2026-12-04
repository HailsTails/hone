import { assert, describe, expect, it, vi } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { repoPathOf } from "../../../../../domain/repository/repo-path-of.ts";
import { editionOf } from "../../../../../domain/rule-set/edition-of.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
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

describe("CD-47 existing raw Git spawn guard", () => {
  it("returns ordered CRLF findings with full trimmed lines and one finding for multiple calls on a line", () => {
    const source = `  ${SPAWN}("${GIT}", ["status"]); ${SPAWN}("${GIT}", ["diff"]);  abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz  \r\nconst fixed = 1;\r\n  execFile('${GIT}', ['status']);  \r\n`;
    const readText = vi.fn<WalkerFile["readText"]>();
    const selected = preparedFor({ file: FILE }).prepareFile({ file: FILE, readText });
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
    const source = `${SPAWN}("${GIT}", []);\n\n\n\n\n\n\nenv: repository.environment\n${SPAWN}("${GIT}", []);\n\n\n\n\n\n\n\nenv: repository.environment\n`;
    const readText = vi.fn<WalkerFile["readText"]>();
    const selected = preparedFor({ file: FILE }).prepareFile({ file: FILE, readText });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");

    const hits = selected.value
      .begin({
        sourceFile: SYNTAX_API.createSourceFile(FILE, source, SYNTAX_API.ScriptTarget.Latest, true),
        anchorAt: vi.fn(),
      })
      .finish();

    expect(hits).toEqual([
      { check: ADDRESS, anchor: { line: 9, column: 0 }, snippet: `${SPAWN}("${GIT}", []);` },
    ]);
  });

  it.each([
    {
      name: "recognized nearby environment shape",
      suffix: "env: hermeticGitEnvironment({});",
      expected: [],
    },
    {
      name: "ambient override after the recognized shape",
      suffix: "env: hermeticGitEnvironment({});\nenv: process.env",
      expected: [
        { check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: `${SPAWN}("${GIT}", []);` },
      ],
    },
  ])("preserves the lexical environment approximation for $name", ({ suffix, expected }) => {
    const source = `${SPAWN}("${GIT}", []);\n${suffix}`;
    const readText = vi.fn<WalkerFile["readText"]>();
    const selected = preparedFor({ file: FILE }).prepareFile({ file: FILE, readText });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");

    const hits = selected.value
      .begin({
        sourceFile: SYNTAX_API.createSourceFile(FILE, source, SYNTAX_API.ScriptTarget.Latest, true),
        anchorAt: vi.fn(),
      })
      .finish();

    expect(hits).toEqual(expected);
  });

  it("reports only a spawn that starts in code, skipping strings and comments, and keeps split-call, alias and nonliteral gaps", () => {
    const source = `const literal = "${SPAWN}('${GIT}', [])";\n${LINE_COMMENT} exec("${GIT}", []);\nrun("${GIT}", []);\n${SPAWN}(\n"${GIT}", []);\n${SPAWN}("node", []);\n${SPAWN}(command, []);\nexeca(\`${GIT}\`, []);\n`;
    const readText = vi.fn<WalkerFile["readText"]>();
    const selected = preparedFor({ file: FILE }).prepareFile({ file: FILE, readText });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");

    const hits = selected.value
      .begin({
        sourceFile: SYNTAX_API.createSourceFile(FILE, source, SYNTAX_API.ScriptTarget.Latest, true),
        anchorAt: vi.fn(),
      })
      .finish();

    expect(hits).toEqual([
      { check: ADDRESS, anchor: { line: 8, column: 0 }, snippet: `execa(\`${GIT}\`, []);` },
    ]);
  });

  it("does not report a git spawn written inside a plain string literal", () => {
    const source = `const example = '${SPAWN}("${GIT}", [])';\n`;
    const readText = vi.fn<WalkerFile["readText"]>();
    const selected = preparedFor({ file: FILE }).prepareFile({ file: FILE, readText });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");

    const hits = selected.value
      .begin({
        sourceFile: SYNTAX_API.createSourceFile(FILE, source, SYNTAX_API.ScriptTarget.Latest, true),
        anchorAt: vi.fn(),
      })
      .finish();

    expect(hits).toEqual([]);
  });

  it("does not report a git spawn written inside template literal text", () => {
    const source = `const example = \`\n${SPAWN}("${GIT}", [])\n\`;\n`;
    const readText = vi.fn<WalkerFile["readText"]>();
    const selected = preparedFor({ file: FILE }).prepareFile({ file: FILE, readText });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");

    const hits = selected.value
      .begin({
        sourceFile: SYNTAX_API.createSourceFile(FILE, source, SYNTAX_API.ScriptTarget.Latest, true),
        anchorAt: vi.fn(),
      })
      .finish();

    expect(hits).toEqual([]);
  });

  it("reports nothing for an eligible clean file", () => {
    const source = "const fixed = 1;";
    const readText = vi.fn<WalkerFile["readText"]>();
    const selected = preparedFor({ file: FILE }).prepareFile({ file: FILE, readText });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");

    const hits = selected.value
      .begin({
        sourceFile: SYNTAX_API.createSourceFile(FILE, source, SYNTAX_API.ScriptTarget.Latest, true),
        anchorAt: vi.fn(),
      })
      .finish();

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
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "TSX test",
      fileName: "src/git.test.tsx",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
    },
    {
      name: "ordinary source",
      fileName: "src/git.ts",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
    {
      name: "JavaScript spec",
      fileName: "src/git.spec.js",
      expected: { outcome: "ok", value: { kind: "syntax", begin: expect.any(Function) } },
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
    { fileName: "src/order.spec.ts", kind: "syntax" },
    { fileName: "src/__tests__/order.ts", kind: "syntax" },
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
