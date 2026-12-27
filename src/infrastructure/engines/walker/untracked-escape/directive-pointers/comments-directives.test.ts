import { assert, describe, expect, it, vi } from "vitest";

import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { CheckSettingValues } from "../../../../../domain/settings/check-settings/check-setting-values.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { observeWalkerFile } from "../../runner/observe-walker-file.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { WalkerRepository } from "../../runner/pieces/walker-piece.ts";
import { defaultTypeScriptModules } from "../../runner/toolchain/typescript-parse.ts";
import { createParsePort } from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./comments-directives.ts";

const FILE = "src/annotations.ts";
const ADDRESS: CheckAddressText = "untracked-escape#directive-pointers";
const { default: typescript } = await defaultTypeScriptModules.typescript();
const LINE_COMMENT = typescript.SyntaxKind.SingleLineCommentTrivia;
const BLOCK_COMMENT = typescript.SyntaxKind.MultiLineCommentTrivia;
const REPOSITORY = {
  readPresence: () => "present",
  disk: textsDisk({ root: "/repo", texts: {} }),
  testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
} satisfies Omit<WalkerRepository, "files">;

const BINDING_WITH_NO_SETTINGS = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/infrastructure/engines/walker/untracked-escape/directive-pointers",
  settingValues: {},
  settings: { module: "comments-directives.ts" },
} satisfies Omit<CheckBinding, "edition">;
const createBinding = (request: { readonly settingValues: CheckSettingValues }) => ({
  ...BINDING_WITH_NO_SETTINGS,
  settingValues: request.settingValues,
});
const BINDING = createBinding({
  settingValues: {
    trackerPatterns: {
      kind: "located-pattern-list",
      value: [{ place: "outside", pattern: /^\(\S+\)$/ }],
    },
  },
});
const SPEC_BINDING = createBinding({
  settingValues: {
    trackerPatterns: {
      kind: "located-pattern-list",
      value: [{ place: "outside", pattern: /^\(spec-\d+\)$/ }],
    },
  },
});
const SPEC_OR_ABC_BINDING = createBinding({
  settingValues: {
    trackerPatterns: {
      kind: "located-pattern-list",
      value: [
        { place: "outside", pattern: /^\(spec-\d+\)$/ },
        { place: "outside", pattern: /^\(ABC-\d+\)$/ },
      ],
    },
  },
});
const ANY_TEXT_BINDING = createBinding({
  settingValues: {
    trackerPatterns: { kind: "located-pattern-list", value: [{ place: "outside", pattern: /.*/ }] },
  },
});

describe("existing annotation capability", () => {
  it.each([
    {
      name: "all-depth excluded directory",
      fileName: "src/node_modules/example.ts",
      kind: "skipped",
    },
    { name: "root-only excluded directory", fileName: "vendor/example.ts", kind: "skipped" },
    { name: "nested root-only directory", fileName: "src/vendor/example.ts", kind: "syntax" },
    { name: "TSX source", fileName: "src/example.tsx", kind: "syntax" },
    { name: "test source", fileName: "src/example.test.ts", kind: "syntax" },
    { name: "declaration source", fileName: "src/example.d.ts", kind: "syntax" },
    { name: "physical scripts source", fileName: "scripts/task.ts", kind: "syntax" },
    { name: "non-TypeScript candidate", fileName: "src/example.js", kind: "skipped" },
  ])("preserves source eligibility without a read for $name", ({ fileName, kind }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [file] },
      syntaxApi: typescript,
    });
    assert(prepared.outcome === "ok");
    const readText = vi.fn().mockReturnValue({
      outcome: "failed",
      error: { kind: "file-unreadable", file, detail: "unexpected read" },
    });

    const selected = prepared.value.createFileCheck({ file, readText });

    assert(selected.outcome === "ok");
    expect(selected.value.kind).toBe(kind);
    expect(readText).not.toHaveBeenCalled();
  });

  it("returns every annotation in category order with supplied anchors", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source =
      "// @ts-expect-error missing\n// biome-ignore lint/example: rationale\n// TODO first\n// TODO second\n";
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: typescript,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValueOnce({ line: 1, column: 2 })
      .mockReturnValueOnce({ line: 2, column: 2 })
      .mockReturnValueOnce({ line: 3, column: 2 })
      .mockReturnValueOnce({ line: 4, column: 2 });
    const observers = selected.value.createObservers({
      sourceFile: typescript.createSourceFile(FILE, source, typescript.ScriptTarget.Latest, true),
      createAnchor,
    });
    const { readComment } = observers;
    assert.isDefined(readComment);

    readComment({ range: { kind: LINE_COMMENT, pos: 0, end: 27 } });
    readComment({ range: { kind: LINE_COMMENT, pos: 28, end: 67 } });
    readComment({ range: { kind: LINE_COMMENT, pos: 68, end: 81 } });
    readComment({ range: { kind: LINE_COMMENT, pos: 82, end: 96 } });
    const hits = observers.readHits();

    const finished = prepared.value.readHits();

    expect(hits).toEqual([
      { check: ADDRESS, anchor: { line: 3, column: 2 }, snippet: "// TODO first" },
      { check: ADDRESS, anchor: { line: 4, column: 2 }, snippet: "// TODO second" },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 2 },
        snippet: "// biome-ignore lint/example: rationale",
      },
      { check: ADDRESS, anchor: { line: 1, column: 2 }, snippet: "// @ts-expect-error missing" },
    ]);
    expect(createAnchor.mock.calls).toEqual([
      [{ position: 0 }],
      [{ position: 28 }],
      [{ position: 68 }],
      [{ position: 82 }],
    ]);
    expect(finished).toEqual({ outcome: "ok", value: [] });
  });

  it("retains complete multiline directive snippets and refuses a tracker outside the comment", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = "/* eslint no-console: off\nreason */\nconst tracker = '(spec-099)';\n";
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: typescript,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 7, column: 2 });
    const observers = selected.value.createObservers({
      sourceFile: typescript.createSourceFile(FILE, source, typescript.ScriptTarget.Latest, true),
      createAnchor,
    });
    const { readComment } = observers;
    assert.isDefined(readComment);

    readComment({ range: { kind: BLOCK_COMMENT, pos: 0, end: 35 } });

    const hits = observers.readHits();

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 7, column: 2 },
        snippet: "/* eslint no-console: off\nreason */",
      },
    ]);
    expect(createAnchor).toHaveBeenCalledExactlyOnceWith({ position: 0 });
  });

  it("reports one task annotation per line for each selected check", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const teamAddress: CheckAddressText = "team-escape#directive-pointers";
    const source = "/* // TODO first */ // TODO second\n// TODO third\n";
    const prepared = check.createPreparedCheck({
      bindings: [
        { ...BINDING, edition: firstEdition.value },
        { ...BINDING, address: teamAddress, edition: firstEdition.value },
      ],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: typescript,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValueOnce({ line: 1, column: 0 })
      .mockReturnValueOnce({ line: 1, column: 0 })
      .mockReturnValueOnce({ line: 2, column: 0 });
    const observers = selected.value.createObservers({
      sourceFile: typescript.createSourceFile(FILE, source, typescript.ScriptTarget.Latest, true),
      createAnchor,
    });
    const { readComment } = observers;
    assert.isDefined(readComment);

    readComment({ range: { kind: BLOCK_COMMENT, pos: 0, end: 19 } });
    readComment({ range: { kind: LINE_COMMENT, pos: 20, end: 34 } });
    readComment({ range: { kind: LINE_COMMENT, pos: 35, end: 48 } });
    const hits = observers.readHits();

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "/* // TODO first */ // TODO second",
      },
      {
        check: teamAddress,
        anchor: { line: 1, column: 0 },
        snippet: "/* // TODO first */ // TODO second",
      },
      { check: ADDRESS, anchor: { line: 2, column: 0 }, snippet: "// TODO third" },
      { check: teamAddress, anchor: { line: 2, column: 0 }, snippet: "// TODO third" },
    ]);
  });

  it("leaves ordinary comments and directive lookalikes in strings alone", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = "const note = '// eslint-disable no-alert';\n// ordinary explanation\n";
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: typescript,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.createObservers({
      sourceFile: typescript.createSourceFile(FILE, source, typescript.ScriptTarget.Latest, true),
      createAnchor: () => ({ line: 7, column: 2 }),
    });
    const { readComment } = observers;
    assert.isDefined(readComment);

    readComment({ range: { kind: LINE_COMMENT, pos: 43, end: 66 } });

    const hits = observers.readHits();

    expect(hits).toEqual([]);
  });
});

describe("Walker comment discovery for TODO annotations", () => {
  it.each([
    {
      name: "does not report a task annotation inside a plain string literal",
      source: "const note = '// TODO later';\n// TODO real\n",
      hits: [
        { check: ADDRESS, file: FILE, anchor: { line: 2, column: 0 }, snippet: "// TODO real" },
      ],
    },
    {
      name: "does not report a task annotation inside a line of template literal text",
      source: "const note = `\nfirst line\n// TODO later\n`;\n// TODO real\n",
      hits: [
        { check: ADDRESS, file: FILE, anchor: { line: 5, column: 0 }, snippet: "// TODO real" },
      ],
    },
  ])("$name", ({ source, hits }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const bindings = [{ ...BINDING, edition: firstEdition.value }];
    const prepared = check.createPreparedCheck({
      bindings,
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: typescript,
    });
    assert(prepared.outcome === "ok");
    const parse = createParsePort({ syntaxApi: typescript });

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [{ modulePath: "comments-directives.ts", bindings, check: prepared.value }],
      parse,
      escapes: [],
    });

    assert(observed.outcome === "ok");
    expect(observed.value.hits).toEqual(hits);
  });
});

describe("type directives", () => {
  it.each([
    {
      name: "an expectation in a line comment",
      comment: "// @ts-expect-error reason",
    },
    { name: "an ignore in a line comment", comment: "// @ts-ignore reason" },
    {
      name: "a file-wide nocheck in a line comment",
      comment: "// @ts-nocheck",
    },
    { name: "an ignore without a space", comment: "//@ts-ignore" },
  ])("flags $name without a tracked reference", ({ comment }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `${comment}\nexport const marker = 1;\n`;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: typescript,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.createObservers({
      sourceFile: typescript.createSourceFile(FILE, source, typescript.ScriptTarget.Latest, true),
      createAnchor: () => ({ line: 7, column: 2 }),
    });
    const { readComment } = observers;
    assert.isDefined(readComment);

    readComment({ range: { kind: LINE_COMMENT, pos: 0, end: comment.length } });

    const hits = observers.readHits();

    expect(hits).toEqual([{ check: ADDRESS, anchor: { line: 7, column: 2 }, snippet: comment }]);
  });

  it.each([
    { name: "an ignore in a block comment", comment: "/* @ts-ignore reason */" },
    { name: "an expectation in a doc comment", comment: "/** @ts-expect-error reason */" },
  ])("flags $name without a tracked reference", ({ comment }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `${comment}\nexport const marker = 1;\n`;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: typescript,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.createObservers({
      sourceFile: typescript.createSourceFile(FILE, source, typescript.ScriptTarget.Latest, true),
      createAnchor: () => ({ line: 7, column: 2 }),
    });
    const { readComment } = observers;
    assert.isDefined(readComment);

    readComment({ range: { kind: BLOCK_COMMENT, pos: 0, end: comment.length } });

    const hits = observers.readHits();

    expect(hits).toEqual([{ check: ADDRESS, anchor: { line: 7, column: 2 }, snippet: comment }]);
  });

  it.each([
    {
      name: "an expectation carrying a tracked reference",
      comment: "// @ts-expect-error reason (#42)",
    },
    {
      name: "an ignore carrying a tracked reference",
      comment: "// @ts-ignore reason (PROJ-7)",
    },
    {
      name: "a nocheck carrying a tracked reference",
      comment: "// @ts-nocheck (spec-099)",
    },
    {
      name: "a directive marker that does not open the comment",
      comment: "// (#42) @ts-ignore reason",
    },
    { name: "a type-check opt-in", comment: "// @ts-check" },
    {
      name: "prose mentioning a directive",
      comment: "// avoid @ts-ignore here",
    },
  ])("accepts $name", ({ comment }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `${comment}\nexport const marker = 1;\n`;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: typescript,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.createObservers({
      sourceFile: typescript.createSourceFile(FILE, source, typescript.ScriptTarget.Latest, true),
      createAnchor: () => ({ line: 7, column: 2 }),
    });
    const { readComment } = observers;
    assert.isDefined(readComment);

    readComment({ range: { kind: LINE_COMMENT, pos: 0, end: comment.length } });

    const hits = observers.readHits();

    expect(hits).toEqual([]);
  });

  it.each([
    {
      name: "a block ignore carrying a tracked reference",
      comment: "/* @ts-ignore reason (#42) */",
    },
  ])("accepts $name", ({ comment }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `${comment}\nexport const marker = 1;\n`;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: typescript,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.createObservers({
      sourceFile: typescript.createSourceFile(FILE, source, typescript.ScriptTarget.Latest, true),
      createAnchor: () => ({ line: 7, column: 2 }),
    });
    const { readComment } = observers;
    assert.isDefined(readComment);

    readComment({ range: { kind: BLOCK_COMMENT, pos: 0, end: comment.length } });

    const hits = observers.readHits();

    expect(hits).toEqual([]);
  });
});

describe("tracked references with the default patterns", () => {
  it.each([
    {
      name: "a linter directive carrying an issue number",
      comment: "// biome-ignore lint/example: rationale (#42)",
    },
    {
      name: "a type directive carrying an issue number",
      comment: "// @ts-expect-error reason (#42)",
    },
    { name: "a task carrying an issue number", comment: "// TODO(#42) later" },
    {
      name: "a linter directive carrying a ticket key",
      comment: "// biome-ignore lint/example: rationale (PROJ-7)",
    },
    {
      name: "a type directive carrying a ticket key",
      comment: "// @ts-expect-error reason (PROJ-7)",
    },
    { name: "a task carrying a ticket key", comment: "// TODO(PROJ-7) later" },
    {
      name: "a linter directive carrying a spec number",
      comment: "// biome-ignore lint/example: rationale (spec-099)",
    },
    {
      name: "a type directive carrying a spec number",
      comment: "// @ts-expect-error reason (spec-099)",
    },
    {
      name: "a task carrying a spec number",
      comment: "// TODO(spec-099) later",
    },
    {
      name: "a linter directive carrying a link with an id",
      comment: "// biome-ignore lint/example: rationale (https://tracker.example/issues/42)",
    },
    {
      name: "a type directive carrying a link with an id",
      comment: "// @ts-expect-error reason (https://tracker.example/issues/42)",
    },
    {
      name: "a task carrying a link with an id",
      comment: "// TODO(https://tracker.example/issues/42) later",
    },
  ])("accepts $name", ({ comment }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `${comment}\nexport const marker = 1;\n`;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: typescript,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.createObservers({
      sourceFile: typescript.createSourceFile(FILE, source, typescript.ScriptTarget.Latest, true),
      createAnchor: () => ({ line: 7, column: 2 }),
    });
    const { readComment } = observers;
    assert.isDefined(readComment);

    readComment({ range: { kind: LINE_COMMENT, pos: 0, end: comment.length } });

    const hits = observers.readHits();

    expect(hits).toEqual([]);
  });

  it.each([
    {
      name: "a linter directive carrying only empty parentheses",
      comment: "// biome-ignore lint/example: rationale ()",
    },
    {
      name: "a type directive carrying only empty parentheses",
      comment: "// @ts-expect-error reason ()",
    },
    {
      name: "a task carrying only empty parentheses",
      comment: "// TODO() later",
    },
    {
      name: "a linter directive carrying only blank parentheses",
      comment: "// biome-ignore lint/example: rationale (  )",
    },
    {
      name: "a type directive carrying only blank parentheses",
      comment: "// @ts-expect-error reason (  )",
    },
    {
      name: "a task carrying only blank parentheses",
      comment: "// TODO(  ) later",
    },
    {
      name: "a linter directive carrying only a word with no digit",
      comment: "// biome-ignore lint/example: rationale (legacy)",
    },
    {
      name: "a type directive carrying only a word with no digit",
      comment: "// @ts-expect-error reason (legacy)",
    },
    {
      name: "a task carrying only a word with no digit",
      comment: "// TODO(legacy) later",
    },
    {
      name: "a linter directive carrying only a single letter",
      comment: "// biome-ignore lint/example: rationale (x)",
    },
    {
      name: "a type directive carrying only a single letter",
      comment: "// @ts-expect-error reason (x)",
    },
    {
      name: "a task carrying only a single letter",
      comment: "// TODO(x) later",
    },
    {
      name: "a linter directive carrying only a reference with a space",
      comment: "// biome-ignore lint/example: rationale (issue 42)",
    },
    {
      name: "a type directive carrying only a reference with a space",
      comment: "// @ts-expect-error reason (issue 42)",
    },
    {
      name: "a task carrying only a reference with a space",
      comment: "// TODO(issue 42) later",
    },
    {
      name: "a linter directive carrying only an unclosed parenthesis",
      comment: "// biome-ignore lint/example: rationale (#42",
    },
    {
      name: "a type directive carrying only an unclosed parenthesis",
      comment: "// @ts-expect-error reason (#42",
    },
    {
      name: "a task carrying only an unclosed parenthesis",
      comment: "// TODO(#42 later",
    },
  ])("flags $name", ({ comment }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `${comment}\nexport const marker = 1;\n`;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: typescript,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.createObservers({
      sourceFile: typescript.createSourceFile(FILE, source, typescript.ScriptTarget.Latest, true),
      createAnchor: () => ({ line: 7, column: 2 }),
    });
    const { readComment } = observers;
    assert.isDefined(readComment);

    readComment({ range: { kind: LINE_COMMENT, pos: 0, end: comment.length } });

    const hits = observers.readHits();

    expect(hits).toEqual([{ check: ADDRESS, anchor: { line: 7, column: 2 }, snippet: comment }]);
  });
});

describe("task annotations", () => {
  it.each([
    {
      name: "a reference right after the annotation",
      comment: "// TODO(#42) later",
    },
    { name: "a reference after a space", comment: "// TODO (#42) later" },
  ])("accepts $name", ({ comment }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `${comment}\nexport const marker = 1;\n`;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: typescript,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.createObservers({
      sourceFile: typescript.createSourceFile(FILE, source, typescript.ScriptTarget.Latest, true),
      createAnchor: () => ({ line: 7, column: 2 }),
    });
    const { readComment } = observers;
    assert.isDefined(readComment);

    readComment({ range: { kind: LINE_COMMENT, pos: 0, end: comment.length } });

    const hits = observers.readHits();

    expect(hits).toEqual([]);
  });

  it.each([
    { name: "a bare annotation", comment: "// TODO later" },
    { name: "empty parentheses", comment: "// TODO() later" },
    {
      name: "a reference further along the line",
      comment: "// TODO later (#42)",
    },
  ])("flags $name", ({ comment }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `${comment}\nexport const marker = 1;\n`;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: typescript,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.createObservers({
      sourceFile: typescript.createSourceFile(FILE, source, typescript.ScriptTarget.Latest, true),
      createAnchor: () => ({ line: 7, column: 2 }),
    });
    const { readComment } = observers;
    assert.isDefined(readComment);

    readComment({ range: { kind: LINE_COMMENT, pos: 0, end: comment.length } });

    const hits = observers.readHits();

    expect(hits).toEqual([{ check: ADDRESS, anchor: { line: 7, column: 2 }, snippet: comment }]);
  });
});

describe("configured tracker patterns", () => {
  it.each([
    {
      name: "a reference the configured pattern chooses",
      comment: "// biome-ignore lint/example: rationale (spec-7)",
      binding: SPEC_BINDING,
    },
    {
      name: "a reference any one of several configured patterns chooses",
      comment: "// @ts-ignore reason (ABC-12)",
      binding: SPEC_OR_ABC_BINDING,
    },
  ])("accepts $name", ({ comment, binding }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `${comment}\nexport const marker = 1;\n`;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...binding, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: typescript,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.createObservers({
      sourceFile: typescript.createSourceFile(FILE, source, typescript.ScriptTarget.Latest, true),
      createAnchor: () => ({ line: 7, column: 2 }),
    });
    const { readComment } = observers;
    assert.isDefined(readComment);

    readComment({ range: { kind: LINE_COMMENT, pos: 0, end: comment.length } });

    const hits = observers.readHits();

    expect(hits).toEqual([]);
  });

  it.each([
    {
      name: "a linter directive whose reference the configured pattern does not choose",
      comment: "// biome-ignore lint/example: rationale (#42)",
      binding: SPEC_BINDING,
    },
    {
      name: "a task whose reference the configured pattern does not choose",
      comment: "// TODO(#42) later",
      binding: SPEC_BINDING,
    },
    {
      name: "a word with no digit, which a loose pattern cannot accept",
      comment: "// biome-ignore lint/example: rationale (legacy)",
      binding: ANY_TEXT_BINDING,
    },
    {
      name: "empty parentheses, which a loose pattern cannot accept",
      comment: "// biome-ignore lint/example: rationale ()",
      binding: ANY_TEXT_BINDING,
    },
    {
      name: "a reference with a space, which a loose pattern cannot accept",
      comment: "// biome-ignore lint/example: rationale (issue 42)",
      binding: ANY_TEXT_BINDING,
    },
  ])("flags $name", ({ comment, binding }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `${comment}\nexport const marker = 1;\n`;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...binding, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: typescript,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.createObservers({
      sourceFile: typescript.createSourceFile(FILE, source, typescript.ScriptTarget.Latest, true),
      createAnchor: () => ({ line: 7, column: 2 }),
    });
    const { readComment } = observers;
    assert.isDefined(readComment);

    readComment({ range: { kind: LINE_COMMENT, pos: 0, end: comment.length } });

    const hits = observers.readHits();

    expect(hits).toEqual([{ check: ADDRESS, anchor: { line: 7, column: 2 }, snippet: comment }]);
  });

  it.each([
    {
      name: "accepts a directive whose reference names a checked file",
      comment: "// @ts-ignore reason (spec-7)",
      readPresence: REPOSITORY.readPresence,
      found: [],
    },
    {
      name: "accepts a directive whose reference names a file no engine checks",
      comment: "// @ts-ignore reason (spec-9)",
      readPresence: REPOSITORY.readPresence,
      found: [],
    },
    {
      name: "flags a directive whose reference names no tracked file, saying which",
      comment: "// @ts-ignore reason (spec-8)",
      readPresence: REPOSITORY.readPresence,
      found: [
        {
          check: ADDRESS,
          anchor: { line: 7, column: 2 },
          snippet: "no tracked file at specs/8.md: // @ts-ignore reason (spec-8)",
        },
      ],
    },
    {
      name: "flags a task whose unchecked target was deleted while still indexed",
      comment: "// TODO(spec-9) later",
      readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("absent"),
      found: [
        {
          check: ADDRESS,
          anchor: { line: 7, column: 2 },
          snippet: "no tracked file at specs/9.md: // TODO(spec-9) later",
        },
      ],
    },
    {
      name: "flags a task whose reference names no tracked file, saying which",
      comment: "// TODO(spec-8) later",
      readPresence: REPOSITORY.readPresence,
      found: [
        {
          check: ADDRESS,
          anchor: { line: 7, column: 2 },
          snippet: "no tracked file at specs/8.md: // TODO(spec-8) later",
        },
      ],
    },
  ])("$name", ({ comment, readPresence, found }) => {
    const paths = {
      file: FILE,
      checked: "specs/7.md",
      unchecked: "specs/9.md",
    };
    assert(areRepoPaths(paths));
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const trackers = [
      { place: "repository", pattern: /^\(spec-(\d+)\)$/, path: "specs/$1.md" },
    ] as const;
    const binding = createBinding({
      settingValues: { trackerPatterns: { kind: "located-pattern-list", value: trackers } },
    });
    const prepared = check.createPreparedCheck({
      bindings: [{ ...binding, edition: edition.value }],
      repository: {
        ...REPOSITORY,
        files: [paths.file, paths.checked],
        readPresence,
      },
      uncheckedFiles: [paths.unchecked],
      syntaxApi: typescript,
    });
    assert(prepared.outcome === "ok");
    const readText = () => ({ outcome: "ok", value: comment }) as const;
    const selected = prepared.value.createFileCheck({ file: paths.file, readText });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.createObservers({
      sourceFile: typescript.createSourceFile(FILE, comment, typescript.ScriptTarget.Latest, true),
      createAnchor: () => ({ line: 7, column: 2 }),
    });
    assert.isDefined(observers.readComment);

    observers.readComment({ range: { kind: LINE_COMMENT, pos: 0, end: comment.length } });

    const hits = observers.readHits();

    expect(hits).toEqual(found);
  });

  it.each([
    { name: "no tracker patterns", binding: BINDING_WITH_NO_SETTINGS },
    {
      name: "tracker patterns of another kind",
      binding: createBinding({
        settingValues: { trackerPatterns: { kind: "text-list", value: ["(spec-"] } },
      }),
    },
  ])("refuses to prepare with $name, naming the check", ({ binding }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const prepared = check.createPreparedCheck({
      bindings: [{ ...binding, edition: firstEdition.value }],
      repository: { ...REPOSITORY, files: [filePath.value] },
      syntaxApi: typescript,
    });

    expect(prepared).toEqual({
      outcome: "failed",
      error: {
        kind: "setting-undeclared",
        pieceRoot: "/install/infrastructure/engines/walker/untracked-escape/directive-pointers",
        check: "untracked-escape#directive-pointers",
        settingKind: "located-pattern-list",
        setting: "trackerPatterns",
      },
    });
  });
});
