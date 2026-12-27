import { assert, describe, expect, it, vi } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import type { CodeLine } from "../../runner/pieces/code-text.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { WalkerFile } from "../../runner/pieces/walker-piece.ts";
import { defaultTypeScriptModules } from "../../runner/toolchain/typescript-parse.ts";
import { check } from "./hermetic-git-spawns.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();
const EMPTY_DISK = textsDisk({ root: "/repo", texts: {} });
const FILE = "tests/git.test.ts";
const ADDRESS: CheckAddressText = "inherited-environment-in-a-subprocess#git-spawn-environment";
const BINDING = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot:
    "/install/infrastructure/engines/walker/inherited-environment-in-a-subprocess/git-spawn-environment",
  settingValues: {},
  settings: { module: "hermetic-git-spawns.ts" },
} satisfies Omit<CheckBinding, "edition">;

describe("existing raw Git spawn guard", () => {
  it("returns ordered findings with full trimmed lines and one finding for multiple calls on a line", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: () => "present",
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    const codeLines: readonly CodeLine[] = [
      {
        source:
          '  spawnSync("git", ["status"]); spawnSync("git", ["diff"]);  abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz  ',
        code: '  spawnSync("   ", ["      "]); spawnSync("   ", ["    "]);  abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz  ',
      },
      { source: "const fixed = 1;", code: "const fixed = 1;" },
      { source: "  execFile('git', ['status']);  ", code: "  execFile('   ', ['      ']);  " },
    ];
    const readText = vi.fn<WalkerFile["readText"]>();
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet:
          'spawnSync("git", ["status"]); spawnSync("git", ["diff"]);  abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz',
      },
      {
        check: ADDRESS,
        anchor: { line: 3, column: 0 },
        snippet: "execFile('git', ['status']);",
      },
    ]);
    expect(readText).not.toHaveBeenCalled();
  });

  it("accepts a recognized environment on the eighth line but not the ninth", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: () => "present",
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    const blankLine: CodeLine = { source: "", code: "" };
    const codeLines: readonly CodeLine[] = [
      { source: 'spawnSync("git", []);', code: 'spawnSync("   ", []);' },
      blankLine,
      blankLine,
      blankLine,
      blankLine,
      blankLine,
      blankLine,
      { source: "env: repository.environment", code: "env: repository.environment" },
      { source: 'spawnSync("git", []);', code: 'spawnSync("   ", []);' },
      blankLine,
      blankLine,
      blankLine,
      blankLine,
      blankLine,
      blankLine,
      blankLine,
      { source: "env: repository.environment", code: "env: repository.environment" },
    ];
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>(),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([
      { check: ADDRESS, anchor: { line: 9, column: 0 }, snippet: 'spawnSync("git", []);' },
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
        { check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: 'spawnSync("git", []);' },
      ],
    },
  ])("preserves the lexical environment approximation for $name", ({ suffixLines, expected }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: () => "present",
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    const codeLines: readonly CodeLine[] = [
      { source: 'spawnSync("git", []);', code: 'spawnSync("   ", []);' },
      ...suffixLines,
    ];
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>(),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual(expected);
  });

  it("reports only a spawn that starts in code, skipping strings and comments, and keeps split-call, alias and nonliteral gaps", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: () => "present",
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    const codeLines: readonly CodeLine[] = [
      {
        source: `const literal = "spawnSync('git', [])";`,
        code: 'const literal = "                    ";',
      },
      { source: '// exec("git", []);', code: "                   " },
      { source: 'run("git", []);', code: 'run("   ", []);' },
      { source: "spawnSync(", code: "spawnSync(" },
      { source: '"git", []);', code: '"   ", []);' },
      { source: 'spawnSync("node", []);', code: 'spawnSync("    ", []);' },
      { source: "spawnSync(command, []);", code: "spawnSync(command, []);" },
      { source: "execa(`git`, []);", code: "execa(`   `, []);" },
    ];
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>(),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([
      { check: ADDRESS, anchor: { line: 8, column: 0 }, snippet: "execa(`git`, []);" },
    ]);
  });

  it("does not report a git spawn written inside a plain string literal", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: () => "present",
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    const codeLines: readonly CodeLine[] = [
      {
        source: `const example = 'spawnSync("git", [])';`,
        code: "const example = '                    ';",
      },
    ];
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

  it("does not report a git spawn written inside template literal text", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: () => "present",
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    const codeLines: readonly CodeLine[] = [
      { source: "const example = `", code: "const example = `" },
      { source: 'spawnSync("git", [])', code: "                    " },
      { source: "`;", code: "`;" },
    ];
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

  it("reports nothing for an eligible clean file", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: () => "present",
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    const codeLines: readonly CodeLine[] = [
      { source: "const fixed = 1;", code: "const fixed = 1;" },
    ];
    const readText = vi.fn<WalkerFile["readText"]>();
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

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
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "TSX test",
      fileName: "src/git.test.tsx",
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "ordinary source",
      fileName: "src/git.ts",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
    {
      name: "JavaScript spec",
      fileName: "src/git.spec.js",
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "undeclared suffix",
      fileName: "src/git.check.ts",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
  ])("preserves the distinct test population for $name", ({ fileName, expected }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [file],
        readPresence: () => "present",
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

describe("the repository's declared test files", () => {
  it.each([{ fileName: "src/order.spec.ts" }, { fileName: "src/__tests__/order.ts" }])(
    "prepares $fileName as code lines under spec and __tests__",
    ({ fileName }) => {
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const file = repoPathSchema.parse(fileName);
      const prepared = check.createPreparedCheck({
        bindings: [{ ...BINDING, edition: firstEdition.value }],
        repository: {
          files: [file],
          readPresence: () => "present",
          disk: EMPTY_DISK,
          testFiles: {
            suffixes: ["spec"],
            folders: ["__tests__"],
            integrationSuffixes: ["integration"],
          },
          readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        },
        syntaxApi: SYNTAX_API,
      });
      assert(prepared.outcome === "ok");
      const readText = vi.fn<WalkerFile["readText"]>();

      const selected = prepared.value.createFileCheck({ file, readText });
      assert(selected.outcome === "ok");
      assert(selected.value.kind === "code-lines");
      const { mapCodeLinesToHits } = selected.value;

      expect(selected).toEqual({
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits },
      });
    },
  );

  it.each([{ fileName: "src/order.test.ts" }])(
    "skips $fileName under spec and __tests__",
    ({ fileName }) => {
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const file = repoPathSchema.parse(fileName);
      const prepared = check.createPreparedCheck({
        bindings: [{ ...BINDING, edition: firstEdition.value }],
        repository: {
          files: [file],
          readPresence: () => "present",
          disk: EMPTY_DISK,
          testFiles: {
            suffixes: ["spec"],
            folders: ["__tests__"],
            integrationSuffixes: ["integration"],
          },
          readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        },
        syntaxApi: SYNTAX_API,
      });
      assert(prepared.outcome === "ok");
      const readText = vi.fn<WalkerFile["readText"]>();

      const selected = prepared.value.createFileCheck({ file, readText });

      expect(selected).toEqual({ outcome: "ok", value: { kind: "skipped" } });
    },
  );
});
