import { assert, describe, expect, it, vi } from "vitest";

import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./any-cast.ts";

const parsed = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

const EMPTY_DISK = textsDisk({ root: "/repo", texts: {} });

const FILE = "src/casts.ts";
const ADDRESS: CheckAddressText = "claimed-type#cast-to-any";
const BINDING = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/infrastructure/engines/walker/claimed-type/cast-to-any",
  settingValues: {},
  settings: { module: "any-cast.ts" },
} satisfies Omit<CheckBinding, "edition">;

describe("existing any-cast capability", () => {
  it("runs TypeScript 6 from the development install", () => {
    assert(parsed.outcome === "ok");

    const { version } = parsed.value.syntaxApi;

    expect(version).toMatch(/^6\./);
  });

  it.each([
    {
      name: "all-depth excluded directory",
      fileName: "src/node_modules/example.ts",
    },
    { name: "root-only excluded directory", fileName: "vendor/example.ts" },
    { name: "non-TypeScript union candidate", fileName: "src/example.test.js" },
  ])("skips $name", ({ fileName }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    assert(parsed.outcome === "ok");

    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [file],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: parsed.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi.fn().mockReturnValue({
      outcome: "failed",
      error: { kind: "file-unreadable", file, detail: "unexpected read" },
    });

    const selected = prepared.value.createFileCheck({ file, readText });

    expect(selected).toEqual({ outcome: "ok", value: { kind: "skipped" } });
    expect(readText).not.toHaveBeenCalled();
  });

  it.each([
    { name: "nested root-only directory", fileName: "src/vendor/example.ts" },
    { name: "TSX source", fileName: "src/example.tsx" },
    { name: "test source", fileName: "src/example.test.ts" },
    { name: "test helper source", fileName: "tests/test-support.ts" },
    { name: "proof script source", fileName: "scripts/install-proof-plan.ts" },
  ])("preserves source-family eligibility for $name", ({ fileName }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    assert(parsed.outcome === "ok");

    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [file],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: parsed.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi.fn().mockReturnValue({
      outcome: "failed",
      error: { kind: "file-unreadable", file, detail: "unexpected read" },
    });

    const selected = prepared.value.createFileCheck({ file, readText });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const { createObservers } = selected.value;

    expect(selected).toEqual({ outcome: "ok", value: { kind: "syntax", createObservers } });
    expect(readText).not.toHaveBeenCalled();
  });

  it("emits an any-cast using the supplied anchor and the existing eighty-character snippet", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source =
      "candidate as any;\nconst description = 'abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz';\n";
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;

    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const file = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 3, column: 2 });
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(observers.readNode);
    const cast = tree.getChildAt(0, tree).getChildAt(0, tree).getChildAt(0, tree);

    observers.readNode({ node: cast });

    const finishedObservations = observers.readHits();

    const finished = prepared.value.readHits();

    expect(finishedObservations).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 3, column: 2 },
        snippet:
          "candidate as any; const description = 'abcdefghijklmnopqrstuvwxyzabcdefghijklmno…",
      },
    ]);
    expect(createAnchor).toHaveBeenCalledExactlyOnceWith({ position: 0 });

    expect(finished).toEqual({ outcome: "ok", value: [] });
  });

  it("returns every violating observation in order including an angle-bracket any assertion", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = "candidate as any;\n<any>other;\n";
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;

    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const file = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValueOnce({ line: 1, column: 0 })
      .mockReturnValueOnce({ line: 2, column: 0 });
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(observers.readNode);
    const first = tree.getChildAt(0, tree).getChildAt(0, tree).getChildAt(0, tree);
    const second = tree.getChildAt(0, tree).getChildAt(1, tree).getChildAt(0, tree);

    observers.readNode({ node: first });
    observers.readNode({ node: second });

    const finishedObservations = observers.readHits();

    expect(finishedObservations).toEqual([
      { check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "candidate as any; <any>other; " },
      { check: ADDRESS, anchor: { line: 2, column: 0 }, snippet: "<any>other; " },
    ]);
    expect(createAnchor.mock.calls).toEqual([[{ position: 0 }], [{ position: 18 }]]);
  });

  it("leaves an any-free unknown widening to unlisted-cast-site and flags an any nested in a multi-argument generic", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = "candidate as unknown;\ncandidate as Map<string, any>;\n";
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;

    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const file = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 3, column: 2 });
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(observers.readNode);
    const unknownCast = tree.getChildAt(0, tree).getChildAt(0, tree).getChildAt(0, tree);
    const genericCast = tree.getChildAt(0, tree).getChildAt(1, tree).getChildAt(0, tree);

    observers.readNode({ node: unknownCast });
    observers.readNode({ node: genericCast });

    const finishedObservations = observers.readHits();

    expect(finishedObservations).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 3, column: 2 },
        snippet: "candidate as Map<string, any>; ",
      },
    ]);
    expect(createAnchor).toHaveBeenCalledExactlyOnceWith({ position: 22 });
  });

  it("does not expand the cast-derived capability to a bare any keyword", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = "let value: any;\n";
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;

    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const file = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 3, column: 2 });
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(observers.readNode);
    const keyword = tree
      .getChildAt(0, tree)
      .getChildAt(0, tree)
      .getChildAt(0, tree)
      .getChildAt(1, tree)
      .getChildAt(0, tree)
      .getChildAt(2, tree);

    observers.readNode({ node: keyword });

    const finishedObservations = observers.readHits();

    expect(finishedObservations).toEqual([]);
    expect(createAnchor).not.toHaveBeenCalled();
  });

  it("does not attribute a later any annotation to an earlier any-free cast", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = "candidate as Profile;\nconst value: any = candidate;\nMODES as const;\n";
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;

    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const file = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 3, column: 2 });
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(observers.readNode);
    const profileCast = tree.getChildAt(0, tree).getChildAt(0, tree).getChildAt(0, tree);
    const constCast = tree.getChildAt(0, tree).getChildAt(2, tree).getChildAt(0, tree);

    observers.readNode({ node: profileCast });
    observers.readNode({ node: constCast });

    const finishedObservations = observers.readHits();

    expect(finishedObservations).toEqual([]);
  });

  it.each([
    {
      name: "an array of any over a property value",
      source: "rows.value as Array<any>;\n",
      snippet: "rows.value as Array<any>; ",
    },
    {
      name: "a record of any",
      source: "raw as Record<string, any>;\n",
      snippet: "raw as Record<string, any>; ",
    },
    {
      name: "a package type over any",
      source: "schema as ZodType<any>;\n",
      snippet: "schema as ZodType<any>; ",
    },
    {
      name: "an any nested in an object type",
      source: "raw as { readonly rows: ReadonlyArray<any> };\n",
      snippet: "raw as { readonly rows: ReadonlyArray<any> }; ",
    },
  ])("flags $name, whatever unlisted-cast-site permits", ({ source, snippet }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;

    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const file = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 3, column: 2 });
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(observers.readNode);
    const cast = tree.getChildAt(0, tree).getChildAt(0, tree).getChildAt(0, tree);

    observers.readNode({ node: cast });

    const finishedObservations = observers.readHits();

    expect(finishedObservations).toEqual([
      { check: ADDRESS, anchor: { line: 3, column: 2 }, snippet },
    ]);
  });
});
