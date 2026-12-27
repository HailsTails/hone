import { assert, describe, expect, it, vi } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { Result } from "../../../../../domain/result.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { PieceFailure } from "../../../../../domain/runner/piece-failure-types.ts";
import type { TestFiles } from "../../../../../domain/settings/test-files.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import type { CodeLine } from "../../runner/pieces/code-text.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { PreparedFileCheck, WalkerFile } from "../../runner/pieces/walker-piece.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./factory-return-types.ts";

const EMPTY_DISK = textsDisk({ root: "/repo", texts: {} });
const TEST_FILES: TestFiles = {
  suffixes: ["test", "spec"],
  folders: [],
  integrationSuffixes: ["integration"],
};
const loadedParsePort = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

const FILE = "src/profile.ts";
const ADDRESS: CheckAddressText = "type-derived-from-code#factory-return-types";
const BINDING = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/infrastructure/engines/walker/type-derived-from-code/factory-return-types",
  settingValues: {},
  settings: { module: "factory-return-types.ts" },
} satisfies Omit<CheckBinding, "edition">;

type EligibilityRow = {
  readonly name: string;
  readonly fileName: string;
  readonly expected: Result<PreparedFileCheck, PieceFailure>;
};

describe("factory-type query check on code text", () => {
  it("compacts and caps a long finding snippet", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      {
        source:
          "  type Result =  ReturnType<typeof customerReconciliationEntriesWaitingForTheNextScheduledBillingCycleAndManualReview>;",
        code: "  type Result =  ReturnType<typeof customerReconciliationEntriesWaitingForTheNextScheduledBillingCycleAndManualReview>;",
      },
    ];
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>(),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet:
          "type Result = ReturnType<typeof customerReconciliationEntriesWaitingForTheNextSc…",
      },
    ]);
  });

  it("reports ordered line findings without reading text", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      {
        source: "type First = ReturnType<typeof createFirst>;",
        code: "type First = ReturnType<typeof createFirst>;",
      },
      { source: "type Second = OwnedSecond;", code: "type Second = OwnedSecond;" },
      {
        source: "type Third = ReturnType<typeof createThird>;",
        code: "type Third = ReturnType<typeof createThird>;",
      },
    ];
    const readText = vi.fn<WalkerFile["readText"]>();
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    const finished = prepared.value.readHits();

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "type First = ReturnType<typeof createFirst>;",
      },
      {
        check: ADDRESS,
        anchor: { line: 3, column: 0 },
        snippet: "type Third = ReturnType<typeof createThird>;",
      },
    ]);
    expect(readText).not.toHaveBeenCalled();
    expect(finished).toEqual({ outcome: "ok", value: [] });
  });

  it("reports one hit per line and ignores partial matches, comments, strings and owned types", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      {
        source: "const literal = 'ReturnType<typeof create>';",
        code: "const literal = '                         ';",
      },
      {
        source: "const stable = 1; // ReturnType<typeof create>",
        code: "const stable = 1;                             ",
      },
      {
        source: "type Twice = [ReturnType<typeof first>, ReturnType<typeof second>];",
        code: "type Twice = [ReturnType<typeof first>, ReturnType<typeof second>];",
      },
      {
        source: "type Unclosed = ReturnType<typeof factory;",
        code: "type Unclosed = ReturnType<typeof factory;",
      },
      { source: "type Split = ReturnType<", code: "type Split = ReturnType<" },
      { source: "typeof factory>;", code: "typeof factory>;" },
      { source: "// ReturnType<typeof ignored>", code: "                             " },
      { source: "/* ReturnType<typeof ignored> */", code: "                                " },
      { source: "/*", code: "  " },
      { source: " * ReturnType<typeof ignored>", code: "                             " },
      { source: " */", code: "   " },
      { source: "type Owned = FactoryResult;", code: "type Owned = FactoryResult;" },
      {
        source: "type Indexed = FactoryOutput['member'];",
        code: "type Indexed = FactoryOutput['      '];",
      },
      { source: "type Runtime = typeof factory;", code: "type Runtime = typeof factory;" },
    ];
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>(),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 3, column: 0 },
        snippet: "type Twice = [ReturnType<typeof first>, ReturnType<typeof second>];",
      },
      {
        check: ADDRESS,
        anchor: { line: 4, column: 0 },
        snippet: "type Unclosed = ReturnType<typeof factory;",
      },
    ]);
  });

  it("reports a real query followed by a comment on the same line", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      {
        source: "type Stable = ReturnType<typeof create>; // ReturnType<typeof create>",
        code: "type Stable = ReturnType<typeof create>;                             ",
      },
    ];
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>(),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "type Stable = ReturnType<typeof create>; // ReturnType<typeof create>",
      },
    ]);
  });

  it("reports no query written inside a plain string literal", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      {
        source: "const text = 'ReturnType<typeof create>';",
        code: "const text = '                         ';",
      },
    ];
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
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

  it("reports no query written inside a template literal", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      {
        source: "const text = `ReturnType<typeof create>`;",
        code: "const text = `                         `;",
      },
    ];
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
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

  it("collapses line whitespace and adds ellipsis only above eighty characters", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const codeLines: readonly CodeLine[] = [
      {
        source:
          "  type\t  Profile = ReturnType<typeof factory>;  //   abcdefghijklmnopqrstuvwxyzabcdefgh   ",
        code: "  type\t  Profile = ReturnType<typeof factory>;                                            ",
      },
      {
        source:
          "  type\t  Profile = ReturnType<typeof factory>;  //   abcdefghijklmnopqrstuvwxyzabcdefghz   ",
        code: "  type\t  Profile = ReturnType<typeof factory>;                                             ",
      },
    ];
    assert(loadedParsePort.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({
      file: filePath.value,
      readText: vi.fn<WalkerFile["readText"]>(),
    });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "code-lines");

    const hits = selected.value.mapCodeLinesToHits({ codeLines });

    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "type Profile = ReturnType<typeof factory>; // abcdefghijklmnopqrstuvwxyzabcdefgh",
      },
      {
        check: ADDRESS,
        anchor: { line: 2, column: 0 },
        snippet:
          "type Profile = ReturnType<typeof factory>; // abcdefghijklmnopqrstuvwxyzabcdefgh…",
      },
    ]);
  });

  it.each<EligibilityRow>([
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
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "TSX source",
      fileName: "src/profile.tsx",
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "test source",
      fileName: "src/profile.test.ts",
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "declaration source",
      fileName: "src/profile.d.ts",
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "physical script",
      fileName: "scripts/profile.ts",
      expected: {
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: expect.any(Function) },
      },
    },
    {
      name: "non-TypeScript candidate",
      fileName: "src/profile.md",
      expected: { outcome: "ok", value: { kind: "skipped" } },
    },
  ])(
    "preserves composed source-family eligibility for $name without reading text",
    ({ fileName, expected }) => {
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const file = repoPathSchema.parse(fileName);
      const readText = vi.fn<WalkerFile["readText"]>();
      assert(loadedParsePort.outcome === "ok");
      const prepared = check.createPreparedCheck({
        bindings: [{ ...BINDING, edition: firstEdition.value }],
        repository: {
          files: [file],
          readPresence: vi.fn().mockReturnValue("present"),
          disk: EMPTY_DISK,
          testFiles: TEST_FILES,
          readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        },
        syntaxApi: loadedParsePort.value.syntaxApi,
      });
      assert(prepared.outcome === "ok");

      const selected = prepared.value.createFileCheck({ file, readText });

      expect(selected).toEqual(expected);
      expect(readText).not.toHaveBeenCalled();
    },
  );
});
