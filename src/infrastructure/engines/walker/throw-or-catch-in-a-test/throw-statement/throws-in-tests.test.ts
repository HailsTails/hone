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
import { check } from "./throws-in-tests.ts";

const EMPTY_DISK = textsDisk({ root: "/repo", texts: {} });
const parsed = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

const ADDRESS: CheckAddressText = "throw-or-catch-in-a-test#throw-statement";
const CLAUSE = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-10",
  checkSettings: {},
  settings: { module: "throws-in-tests.ts" },
} satisfies Omit<CheckBinding, "edition">;

describe("CD-10 existing test throw observation", () => {
  it("loads the TypeScript 6 line from the development install", () => {
    assert(parsed.outcome === "ok");
    expect(parsed.value.syntaxApi.version).toMatch(/^6\./);
  });

  it("reports every top-level throw in an eligible TSX test in observation order", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const file = createRepoPath("src/example.test.tsx");
    assert(file.outcome === "ok");
    const source = "throw first;\nthrow second;\n";
    const prepared = check.createCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [file.value],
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
    const selected = prepared.value.createFileCheck({
      file: file.value,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(
      file.value,
      source,
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 5, column: 2 })
      .mockReturnValueOnce({ line: 5, column: 2 })
      .mockReturnValueOnce({ line: 6, column: 0 });
    const observers = selected.value.createObservers({ sourceFile: tree, createAnchor });
    const first = tree.getChildAt(0, tree).getChildAt(0, tree);
    const second = tree.getChildAt(0, tree).getChildAt(1, tree);
    assert.isDefined(observers.readNode);

    observers.readNode({ node: first });
    observers.readNode({ node: second });

    const findings = observers.readHits();

    expect(findings).toEqual([
      { check: ADDRESS, anchor: { line: 5, column: 2 }, snippet: "throw first;" },
      { check: ADDRESS, anchor: { line: 6, column: 0 }, snippet: "throw second;" },
    ]);
    expect(createAnchor.mock.calls).toEqual([[{ position: 0 }], [{ position: 13 }]]);
  });

  it("allows the corrected assertion call without adding a throw finding", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const file = createRepoPath("src/example.test.ts");
    assert(file.outcome === "ok");
    const source = "assert.fail('failure');\n";
    const prepared = check.createCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [file.value],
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
    const selected = prepared.value.createFileCheck({
      file: file.value,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(
      file.value,
      source,
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 5, column: 2 });
    const observers = selected.value.createObservers({ sourceFile: tree, createAnchor });
    const statement = tree.getChildAt(0, tree).getChildAt(0, tree);
    assert.isDefined(observers.readNode);

    observers.readNode({ node: statement });

    const findings = observers.readHits();

    expect(findings).toEqual([]);
    expect(createAnchor).not.toHaveBeenCalled();
  });

  it.each(["src/example.test.ts", "src/example.test.tsx"])("observes a throw in %s", (fileName) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const file = repoPathSchema.parse(fileName);
    const source = "throw failure;\n";
    const prepared = check.createCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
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
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(file, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 5, column: 2 });
    const observers = selected.value.createObservers({ sourceFile: tree, createAnchor });
    const statement = tree.getChildAt(0, tree).getChildAt(0, tree);
    assert.isDefined(observers.readNode);

    observers.readNode({ node: statement });
    const findings = observers.readHits();

    expect(findings).toEqual([
      { check: ADDRESS, anchor: { line: 5, column: 2 }, snippet: "throw failure;" },
    ]);
  });

  it.each([
    "src/example.ts",
    "src/example.test.js",
    "src/example.check.ts",
    "src/example.test.mts",
    "src/example.test.cts",
    "src/node_modules/example.test.ts",
    "vendor/example.test.ts",
  ])("preserves the existing test-family exclusion for %s", (fileName) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    const prepared = check.createCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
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
    const readText = vi.fn().mockReturnValue({ outcome: "ok", value: "throw failure;\n" });

    const selected = prepared.value.createFileCheck({ file, readText });

    expect(selected).toEqual({ outcome: "ok", value: { kind: "skipped" } });
    expect(readText).not.toHaveBeenCalled();
  });

  it("retains an eligible test under a nested root-only directory without reading during preparation", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const file = createRepoPath("src/vendor/example.test.ts");
    assert(file.outcome === "ok");
    const prepared = check.createCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [file.value],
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
      error: { kind: "file-unreadable", file: file.value, detail: "unexpected read" },
    });

    const selected = prepared.value.createFileCheck({ file: file.value, readText });

    expect(selected).toMatchObject({
      outcome: "ok",
      value: { kind: "syntax", createObservers: expect.any(Function) },
    });
    expect(readText).not.toHaveBeenCalled();
  });
});

describe("the repository's declared test files", () => {
  it.each([
    { fileName: "src/order.spec.ts", kind: "syntax" },
    { fileName: "src/__tests__/order.ts", kind: "syntax" },
    { fileName: "src/order.test.ts", kind: "skipped" },
  ])("prepares $fileName as $kind under spec and __tests__", ({ fileName, kind }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    const prepared = check.createCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [file],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: {
          suffixes: ["spec"],
          folders: ["__tests__"],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: parsed.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const selected = prepared.value.createFileCheck({
      file,
      readText: () => ({ outcome: "ok", value: "" }),
    });

    expect(selected).toMatchObject({ outcome: "ok", value: { kind } });
  });
});
