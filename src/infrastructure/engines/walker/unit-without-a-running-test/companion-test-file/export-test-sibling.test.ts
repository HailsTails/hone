import { assert, describe, expect, it, vi } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { repoPathOf } from "../../../../../domain/repository/repo-path-of.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./export-test-sibling.ts";

const EMPTY_DISK = textsDisk({ root: "/repo", texts: {} });
const parsed = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

const FILE = repoPathOf("src/view.tsx");
const SIBLING = repoPathOf("src/view.test.tsx");
const ADDRESS: CheckAddressText = "unit-without-a-running-test#companion-test-file";
const CLAUSE = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-23",
  checkSettings: {},
  settings: { module: "export-test-sibling.ts" },
} satisfies Omit<CheckBinding, "edition">;

describe("CD-23 existing exported-source sibling obligation", () => {
  it("loads the TypeScript 6 line from the development install", () => {
    assert(parsed.outcome === "ok");
    expect(parsed.value.syntaxApi.version).toMatch(/^6\./);
  });

  it("reports an exported runtime source without its co-located test sibling at the file anchor", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const source = "export const value = 1;\n";
    const prepared = check.prepare({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [FILE],
        exists: vi.fn().mockReturnValue("absent"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.prepareFile({
      file: FILE,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.begin({
      sourceFile: syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true),
      anchorAt: vi.fn().mockReturnValue({ line: 1, column: 0 }),
    });

    const findings = observers.finish();

    expect(findings).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "missing co-located *.test.ts(x) sibling",
      },
    ]);
  });

  it("accepts the existing TSX test sibling in the supplied repository population", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const source = "export const value = 1;\n";
    const prepared = check.prepare({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [FILE, SIBLING],
        exists: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.prepareFile({
      file: FILE,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.begin({
      sourceFile: syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true),
      anchorAt: vi.fn().mockReturnValue({ line: 1, column: 0 }),
    });

    const findings = observers.finish();

    expect(findings).toEqual([]);
  });

  it("reports a default-export assignment without its co-located test sibling", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const source = "export default value;\n";
    const prepared = check.prepare({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [FILE],
        exists: vi.fn().mockReturnValue("absent"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.prepareFile({
      file: FILE,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.begin({
      sourceFile: syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true),
      anchorAt: vi.fn().mockReturnValue({ line: 1, column: 0 }),
    });

    const findings = observers.finish();

    expect(findings).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "missing co-located *.test.ts(x) sibling",
      },
    ]);
  });

  it("reports a runtime named export without its co-located test sibling", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const source = "const value = 1;\nexport { value };\n";
    const prepared = check.prepare({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [FILE],
        exists: vi.fn().mockReturnValue("absent"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.prepareFile({
      file: FILE,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.begin({
      sourceFile: syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true),
      anchorAt: vi.fn().mockReturnValue({ line: 1, column: 0 }),
    });

    const findings = observers.finish();

    expect(findings).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "missing co-located *.test.ts(x) sibling",
      },
    ]);
  });

  it("excludes both forms of type-only named exports from sibling obligations", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const source =
      "export type { First } from './first.ts';\nexport { type Second } from './second.ts';\n";
    const prepared = check.prepare({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [FILE],
        exists: vi.fn().mockReturnValue("absent"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.prepareFile({
      file: FILE,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.begin({
      sourceFile: syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true),
      anchorAt: vi.fn().mockReturnValue({ line: 1, column: 0 }),
    });

    const findings = observers.finish();

    expect(findings).toEqual([]);
  });

  it("accepts an exported TS source with its matching TS test sibling", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const file = repoPathOf("src/value.ts");
    const sibling = repoPathOf("src/value.test.ts");
    const source = "export const value = 1;\n";
    const prepared = check.prepare({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [file, sibling],
        exists: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.prepareFile({
      file,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.begin({
      sourceFile: syntaxApi.createSourceFile(file, source, syntaxApi.ScriptTarget.Latest, true),
      anchorAt: vi.fn().mockReturnValue({ line: 1, column: 0 }),
    });

    const findings = observers.finish();

    expect(findings).toEqual([]);
  });

  it("retains type-only and declare-only export exclusions", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const source =
      "export type Value = { readonly name: string };\nexport declare const value: Value;\n";
    const prepared = check.prepare({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [FILE],
        exists: vi.fn().mockReturnValue("absent"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.prepareFile({
      file: FILE,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.begin({
      sourceFile: syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true),
      anchorAt: vi.fn().mockReturnValue({ line: 1, column: 0 }),
    });

    const findings = observers.finish();

    expect(findings).toEqual([]);
  });

  it("preserves the existing export-star and unexported-runtime classification gaps", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const source = "export * from './module.ts';\nconst hidden = 1;\n";
    const prepared = check.prepare({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [FILE],
        exists: vi.fn().mockReturnValue("absent"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.prepareFile({
      file: FILE,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.begin({
      sourceFile: syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true),
      anchorAt: vi.fn().mockReturnValue({ line: 1, column: 0 }),
    });

    const findings = observers.finish();

    expect(findings).toEqual([]);
  });

  it.each([
    "src/view.test.ts",
    "src/view.spec.ts",
    "src/view.js",
    "src/view.d.ts",
    "src/__tests__/fixture.ts",
    "src/node_modules/view.ts",
    "vendor/view.ts",
  ])("preserves the existing companion-check exclusion for %s", (fileName) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    const prepared = check.prepare({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [file],
        exists: vi.fn().mockReturnValue("absent"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
      },
      syntaxApi: parsed.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi.fn().mockReturnValue({ outcome: "ok", value: "export const value = 1;\n" });

    const selected = prepared.value.prepareFile({ file, readText });

    expect(selected).toEqual({ outcome: "ok", value: { kind: "skipped" } });
    expect(readText).not.toHaveBeenCalled();
  });

  it.each(["src/vendor/view.ts", "src/scripts/task.ts", "scripts/task.ts", "ui/view.tsx"])(
    "retains authored source for %s",
    (fileName) => {
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      assert(parsed.outcome === "ok");
      const file = repoPathSchema.parse(fileName);
      const prepared = check.prepare({
        bindings: [{ ...CLAUSE, edition: firstEdition.value }],
        repository: {
          files: [file],
          exists: vi.fn().mockReturnValue("absent"),
          disk: EMPTY_DISK,
          testFiles: {
            suffixes: ["test", "spec"],
            folders: [],
            integrationSuffixes: ["integration"],
          },
        },
        syntaxApi: parsed.value.syntaxApi,
      });
      assert(prepared.outcome === "ok");
      const readText = vi.fn().mockReturnValue({
        outcome: "failed",
        error: { kind: "file-unreadable", file, detail: "unexpected read" },
      });

      const selected = prepared.value.prepareFile({ file, readText });

      expect(selected).toMatchObject({
        outcome: "ok",
        value: { kind: "syntax", begin: expect.any(Function) },
      });
      expect(readText).not.toHaveBeenCalled();
    },
  );
});

describe("the repository's declared test files", () => {
  it.each([
    { fileName: "src/view.check.ts", kind: "skipped" },
    { fileName: "src/__tests__/view.ts", kind: "skipped" },
    { fileName: "src/view.test.ts", kind: "syntax" },
  ])("prepares $fileName as $kind where tests are named .check", ({ fileName, kind }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    const prepared = check.prepare({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [file],
        exists: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: { suffixes: ["check"], folders: [], integrationSuffixes: ["integration"] },
      },
      syntaxApi: parsed.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const selected = prepared.value.prepareFile({
      file,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: "" }),
    });

    expect(selected).toMatchObject({ outcome: "ok", value: { kind } });
  });

  it.each([
    { files: [repoPathOf("src/value.ts"), repoPathOf("src/value.check.ts")], hits: [] },
    {
      files: [repoPathOf("src/value.ts"), repoPathOf("src/value.test.ts")],
      hits: [
        {
          check: ADDRESS,
          anchor: { line: 1, column: 0 },
          snippet: "missing co-located *.check.ts(x) sibling",
        },
      ],
    },
  ])("judges src/value.ts beside its siblings by the declared suffix", ({ files, hits }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const file = repoPathOf("src/value.ts");
    const source = "export const value = 1;\n";
    const prepared = check.prepare({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files,
        exists: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: { suffixes: ["check"], folders: [], integrationSuffixes: ["integration"] },
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.prepareFile({
      file,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.begin({
      sourceFile: syntaxApi.createSourceFile(file, source, syntaxApi.ScriptTarget.Latest, true),
      anchorAt: vi.fn().mockReturnValue({ line: 1, column: 0 }),
    });

    const findings = observers.finish();

    expect(findings).toEqual(hits);
  });

  it.each([
    { file: repoPathOf("src/value.ts"), sibling: repoPathOf("src/value.spec.ts") },
    { file: repoPathOf("src/view.tsx"), sibling: repoPathOf("src/view.spec.tsx") },
    { file: repoPathOf("src/view.tsx"), sibling: repoPathOf("src/view.test.tsx") },
  ])("accepts $sibling beside $file where tests are named .test or .spec", ({ file, sibling }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const source = "export const value = 1;\n";
    const prepared = check.prepare({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [file, sibling],
        exists: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.prepareFile({
      file,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.begin({
      sourceFile: syntaxApi.createSourceFile(file, source, syntaxApi.ScriptTarget.Latest, true),
      anchorAt: vi.fn().mockReturnValue({ line: 1, column: 0 }),
    });

    const findings = observers.finish();

    expect(findings).toEqual([]);
  });

  it("reports src/order.ts beside only an order.spec.ts when only .test is declared", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const file = repoPathOf("src/order.ts");
    const source = "export const order = 1;\n";
    const prepared = check.prepare({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [file, repoPathOf("src/order.spec.ts")],
        exists: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.prepareFile({
      file,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.begin({
      sourceFile: syntaxApi.createSourceFile(file, source, syntaxApi.ScriptTarget.Latest, true),
      anchorAt: vi.fn().mockReturnValue({ line: 1, column: 0 }),
    });

    const findings = observers.finish();

    expect(findings).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "missing co-located *.test.ts(x) sibling",
      },
    ]);
  });

  it("reads an order.spec.ts as production when only .test is declared", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const file = repoPathOf("src/order.spec.ts");
    const prepared = check.prepare({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [file],
        exists: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
      },
      syntaxApi: parsed.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const selected = prepared.value.prepareFile({
      file,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: "" }),
    });

    expect(selected).toMatchObject({ outcome: "ok", value: { kind: "syntax" } });
  });
});
