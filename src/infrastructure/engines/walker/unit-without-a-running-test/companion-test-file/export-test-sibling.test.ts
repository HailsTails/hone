import { assert, describe, expect, it, vi } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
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

const FILE = "src/view.tsx";
const ADDRESS: CheckAddressText = "unit-without-a-running-test#companion-test-file";
const BINDING = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot:
    "/install/infrastructure/engines/walker/unit-without-a-running-test/companion-test-file",
  settingValues: {},
  settings: { module: "export-test-sibling.ts" },
} satisfies Omit<CheckBinding, "edition">;

describe("existing exported-source sibling obligation", () => {
  it("loads the TypeScript 6 line from the development install", () => {
    assert(parsed.outcome === "ok");
    expect(parsed.value.syntaxApi.version).toMatch(/^6\./);
  });

  it("reports an exported runtime source without its co-located test sibling at the file anchor", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const source = "export const value = 1;\n";
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("absent"),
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
      file: filePath.value,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.createObservers({
      sourceFile: syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true),
      createAnchor: vi.fn().mockReturnValue({ line: 1, column: 0 }),
    });

    const findings = observers.readHits();

    expect(findings).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "missing co-located *.test.ts(x) sibling",
      },
    ]);
  });

  it("accepts the existing TSX test sibling in the supplied repository population", () => {
    const siblingPath = "src/view.test.tsx";
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const sibling = createRepoPath(siblingPath);
    assert(sibling.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const source = "export const value = 1;\n";
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value, sibling.value],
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
      file: filePath.value,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.createObservers({
      sourceFile: syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true),
      createAnchor: vi.fn().mockReturnValue({ line: 1, column: 0 }),
    });

    const findings = observers.readHits();

    expect(findings).toEqual([]);
  });

  it("reports a default-export assignment without its co-located test sibling", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const source = "export default value;\n";
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("absent"),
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
      file: filePath.value,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.createObservers({
      sourceFile: syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true),
      createAnchor: vi.fn().mockReturnValue({ line: 1, column: 0 }),
    });

    const findings = observers.readHits();

    expect(findings).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "missing co-located *.test.ts(x) sibling",
      },
    ]);
  });

  it("reports a runtime named export without its co-located test sibling", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const source = "const value = 1;\nexport { value };\n";
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("absent"),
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
      file: filePath.value,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.createObservers({
      sourceFile: syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true),
      createAnchor: vi.fn().mockReturnValue({ line: 1, column: 0 }),
    });

    const findings = observers.readHits();

    expect(findings).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "missing co-located *.test.ts(x) sibling",
      },
    ]);
  });

  it("excludes both forms of type-only named exports from sibling obligations", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const source =
      "export type { First } from './first.ts';\nexport { type Second } from './second.ts';\n";
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("absent"),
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
      file: filePath.value,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.createObservers({
      sourceFile: syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true),
      createAnchor: vi.fn().mockReturnValue({ line: 1, column: 0 }),
    });

    const findings = observers.readHits();

    expect(findings).toEqual([]);
  });

  it("accepts an exported TS source with its matching TS test sibling", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const file = createRepoPath("src/value.ts");
    assert(file.outcome === "ok");
    const sibling = createRepoPath("src/value.test.ts");
    assert(sibling.outcome === "ok");
    const source = "export const value = 1;\n";
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [file.value, sibling.value],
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
    const observers = selected.value.createObservers({
      sourceFile: syntaxApi.createSourceFile(
        file.value,
        source,
        syntaxApi.ScriptTarget.Latest,
        true,
      ),
      createAnchor: vi.fn().mockReturnValue({ line: 1, column: 0 }),
    });

    const findings = observers.readHits();

    expect(findings).toEqual([]);
  });

  it("retains type-only and declare-only export exclusions", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const source =
      "export type Value = { readonly name: string };\nexport declare const value: Value;\n";
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("absent"),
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
      file: filePath.value,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.createObservers({
      sourceFile: syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true),
      createAnchor: vi.fn().mockReturnValue({ line: 1, column: 0 }),
    });

    const findings = observers.readHits();

    expect(findings).toEqual([]);
  });

  it("preserves the existing export-star and unexported-runtime classification gaps", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const source = "export * from './module.ts';\nconst hidden = 1;\n";
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("absent"),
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
      file: filePath.value,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.createObservers({
      sourceFile: syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true),
      createAnchor: vi.fn().mockReturnValue({ line: 1, column: 0 }),
    });

    const findings = observers.readHits();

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
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [file],
        readPresence: vi.fn().mockReturnValue("absent"),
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
    const readText = vi.fn().mockReturnValue({ outcome: "ok", value: "export const value = 1;\n" });

    const selected = prepared.value.createFileCheck({ file, readText });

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
      const prepared = check.createPreparedCheck({
        bindings: [{ ...BINDING, edition: firstEdition.value }],
        repository: {
          files: [file],
          readPresence: vi.fn().mockReturnValue("absent"),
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
    },
  );
});

describe("the repository's declared test files", () => {
  it.each([{ fileName: "src/view.check.ts" }, { fileName: "src/__tests__/view.ts" }])(
    "skips $fileName where tests are named .check",
    ({ fileName }) => {
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      assert(parsed.outcome === "ok");
      const file = repoPathSchema.parse(fileName);
      const prepared = check.createPreparedCheck({
        bindings: [{ ...BINDING, edition: firstEdition.value }],
        repository: {
          files: [file],
          readPresence: vi.fn().mockReturnValue("present"),
          disk: EMPTY_DISK,
          testFiles: { suffixes: ["check"], folders: [], integrationSuffixes: ["integration"] },
          readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        },
        syntaxApi: parsed.value.syntaxApi,
      });
      assert(prepared.outcome === "ok");

      const selected = prepared.value.createFileCheck({
        file,
        readText: vi.fn().mockReturnValue({ outcome: "ok", value: "" }),
      });

      expect(selected).toEqual({ outcome: "ok", value: { kind: "skipped" } });
    },
  );

  it.each([{ fileName: "src/view.test.ts" }])(
    "prepares $fileName as syntax where tests are named .check",
    ({ fileName }) => {
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      assert(parsed.outcome === "ok");
      const file = repoPathSchema.parse(fileName);
      const prepared = check.createPreparedCheck({
        bindings: [{ ...BINDING, edition: firstEdition.value }],
        repository: {
          files: [file],
          readPresence: vi.fn().mockReturnValue("present"),
          disk: EMPTY_DISK,
          testFiles: { suffixes: ["check"], folders: [], integrationSuffixes: ["integration"] },
          readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        },
        syntaxApi: parsed.value.syntaxApi,
      });
      assert(prepared.outcome === "ok");

      const selected = prepared.value.createFileCheck({
        file,
        readText: vi.fn().mockReturnValue({ outcome: "ok", value: "" }),
      });
      assert(selected.outcome === "ok");
      assert(selected.value.kind === "syntax");
      const { createObservers } = selected.value;

      expect(selected).toEqual({ outcome: "ok", value: { kind: "syntax", createObservers } });
    },
  );

  it.each([
    { files: ["src/value.ts", "src/value.check.ts"], hits: [] },
    {
      files: ["src/value.ts", "src/value.test.ts"],
      hits: [
        {
          check: ADDRESS,
          anchor: { line: 1, column: 0 },
          snippet: "missing co-located *.check.ts(x) sibling",
        },
      ],
    },
  ] as const)(
    "judges src/value.ts beside its siblings by the declared suffix",
    ({ files, hits }) => {
      const tracked = everyOk({ entries: files, resolve: (text) => createRepoPath(text) });
      assert(tracked.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      assert(parsed.outcome === "ok");
      const syntaxApi = parsed.value.syntaxApi;
      const file = createRepoPath("src/value.ts");
      assert(file.outcome === "ok");
      const source = "export const value = 1;\n";
      const prepared = check.createPreparedCheck({
        bindings: [{ ...BINDING, edition: firstEdition.value }],
        repository: {
          files: tracked.value,
          readPresence: vi.fn().mockReturnValue("present"),
          disk: EMPTY_DISK,
          testFiles: { suffixes: ["check"], folders: [], integrationSuffixes: ["integration"] },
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
      const observers = selected.value.createObservers({
        sourceFile: syntaxApi.createSourceFile(
          file.value,
          source,
          syntaxApi.ScriptTarget.Latest,
          true,
        ),
        createAnchor: vi.fn().mockReturnValue({ line: 1, column: 0 }),
      });

      const findings = observers.readHits();

      expect(findings).toEqual(hits);
    },
  );

  it.each([
    { file: "src/value.ts", sibling: "src/value.spec.ts" },
    { file: "src/view.tsx", sibling: "src/view.spec.tsx" },
    { file: "src/view.tsx", sibling: "src/view.test.tsx" },
  ] as const)(
    "accepts $sibling beside $file where tests are named .test or .spec",
    ({ file, sibling }) => {
      const filePath = createRepoPath(file);
      assert(filePath.outcome === "ok");
      const siblingPath = createRepoPath(sibling);
      assert(siblingPath.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      assert(parsed.outcome === "ok");
      const syntaxApi = parsed.value.syntaxApi;
      const source = "export const value = 1;\n";
      const prepared = check.createPreparedCheck({
        bindings: [{ ...BINDING, edition: firstEdition.value }],
        repository: {
          files: [filePath.value, siblingPath.value],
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
        file: filePath.value,
        readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
      });
      assert(selected.outcome === "ok");
      assert(selected.value.kind === "syntax");
      const observers = selected.value.createObservers({
        sourceFile: syntaxApi.createSourceFile(
          filePath.value,
          source,
          syntaxApi.ScriptTarget.Latest,
          true,
        ),
        createAnchor: vi.fn().mockReturnValue({ line: 1, column: 0 }),
      });

      const findings = observers.readHits();

      expect(findings).toEqual([]);
    },
  );

  it("reports src/order.ts beside only an order.spec.ts when only .test is declared", () => {
    const orderSpec = createRepoPath("src/order.spec.ts");
    assert(orderSpec.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const file = createRepoPath("src/order.ts");
    assert(file.outcome === "ok");
    const source = "export const order = 1;\n";
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [file.value, orderSpec.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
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
    const observers = selected.value.createObservers({
      sourceFile: syntaxApi.createSourceFile(
        file.value,
        source,
        syntaxApi.ScriptTarget.Latest,
        true,
      ),
      createAnchor: vi.fn().mockReturnValue({ line: 1, column: 0 }),
    });

    const findings = observers.readHits();

    expect(findings).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "missing co-located *.test.ts(x) sibling",
      },
    ]);
  });

  it("asks a file in a folder that names its own tests for a sibling by that folder's suffix", () => {
    const paths = { file: "web/order.ts", sibling: "web/order.test.ts", web: "web" };
    assert(areRepoPaths(paths));
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const source = "export const order = 1;\n";
    const inFolders = [
      {
        within: paths.web,
        suffixes: ["check"],
        folders: [],
        integrationSuffixes: [],
      },
    ] as const;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [paths.file, paths.sibling],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: [], inFolders },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: paths.file,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: source }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const observers = selected.value.createObservers({
      sourceFile: syntaxApi.createSourceFile(
        paths.file,
        source,
        syntaxApi.ScriptTarget.Latest,
        true,
      ),
      createAnchor: vi.fn().mockReturnValue({ line: 1, column: 0 }),
    });

    const findings = observers.readHits();

    expect(findings).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "missing co-located *.check.ts(x) sibling",
      },
    ]);
  });

  it("reads an order.spec.ts as production when only .test is declared", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const file = createRepoPath("src/order.spec.ts");
    assert(file.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [file.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: parsed.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const selected = prepared.value.createFileCheck({
      file: file.value,
      readText: vi.fn().mockReturnValue({ outcome: "ok", value: "" }),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const { createObservers } = selected.value;

    expect(selected).toEqual({ outcome: "ok", value: { kind: "syntax", createObservers } });
  });
});
