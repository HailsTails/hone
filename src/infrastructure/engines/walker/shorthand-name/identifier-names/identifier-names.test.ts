import { assert, describe, expect, it, vi } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { observeWalkerFile } from "../../runner/observe-walker-file.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { WalkerFile, WalkerRepository } from "../../runner/pieces/walker-piece.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./identifier-names.ts";

const EMPTY_DISK = textsDisk({ root: "/repo", texts: {} });
const parsed = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

const FILE = "src/naming.ts";
const ADDRESS: CheckAddressText = "shorthand-name#identifier-names";
const BINDING = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/pieces/shorthand-name/identifier-names",
  settingValues: {},
  settings: { module: "identifier-names.ts" },
} satisfies Omit<CheckBinding, "edition">;

describe("the typescript line", () => {
  it("loads TypeScript 6 from the development install", () => {
    assert(parsed.outcome === "ok");

    const version = parsed.value.syntaxApi.version;

    expect(version).toMatch(/^6\./);
  });
});

describe("existing binding-name capability", () => {
  it.each([
    {
      name: "all-depth excluded directory",
      fileName: "src/node_modules/example.ts",
    },
    { name: "root-only excluded directory", fileName: "vendor/example.ts" },
    { name: "non-TypeScript candidate", fileName: "src/example.js" },
  ])("skips without a read for $name", ({ fileName }) => {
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

    const preparedFile = prepared.value.createFileCheck({ file, readText });

    expect(preparedFile).toEqual({ outcome: "ok", value: { kind: "skipped" } });
    expect(readText).not.toHaveBeenCalled();
  });

  it.each([
    { name: "nested root-only directory", fileName: "src/vendor/example.ts" },
    { name: "TSX source", fileName: "src/example.tsx" },
    { name: "test source", fileName: "src/example.test.ts" },
    { name: "declaration source", fileName: "src/example.d.ts" },
    { name: "physical scripts source", fileName: "scripts/task.ts" },
  ])("preserves source eligibility without a read for $name", ({ fileName }) => {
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

    const preparedFile = prepared.value.createFileCheck({ file, readText });
    assert(preparedFile.outcome === "ok");
    assert(preparedFile.value.kind === "syntax");
    const { createObservers } = preparedFile.value;

    expect(preparedFile).toEqual({ outcome: "ok", value: { kind: "syntax", createObservers } });
    expect(readText).not.toHaveBeenCalled();
  });

  it("returns all variable, named-function and parameter observations in order", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const repository: WalkerRepository = {
      files: [filePath.value],
      readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    };
    const source = "const data = 1;\nfunction cb(value: number) {}\n";
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;
    const prepared = check.createPreparedCheck({ bindings: [binding], repository, syntaxApi });
    assert(prepared.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    const pieces = [
      {
        modulePath: "/pieces/shorthand-name/identifier-names/identifier-names.ts",
        bindings: [binding],
        check: prepared.value,
      },
    ];

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces,
      parse: parsed.value,
      escapes: [],
    });

    const checkHits = prepared.value.readHits();

    assert(observed.outcome === "ok");

    expect(observed.value.hits).toEqual([
      {
        file: FILE,
        check: ADDRESS,
        anchor: { line: 1, column: 6 },
        snippet: "data = 1; function cb(value: number) {} ",
      },
      {
        file: FILE,
        check: ADDRESS,
        anchor: { line: 2, column: 9 },
        snippet: "cb(value: number) {} ",
      },
      {
        file: FILE,
        check: ADDRESS,
        anchor: { line: 2, column: 12 },
        snippet: "value: number) {} ",
      },
    ]);
    expect(checkHits).toEqual({ outcome: "ok", value: [] });
  });

  it("retains case-sensitive domain and unused names while excluding nonbinding identifiers", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const repository: WalkerRepository = {
      files: [filePath.value],
      readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    };
    const source =
      "const Data = 1;\nconst _data = 2;\nfunction render(accountData: number) {}\nconst profile = { data: 1 };\nprofile.data;\n";
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;
    const prepared = check.createPreparedCheck({ bindings: [binding], repository, syntaxApi });
    assert(prepared.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    const pieces = [
      {
        modulePath: "/pieces/shorthand-name/identifier-names/identifier-names.ts",
        bindings: [binding],
        check: prepared.value,
      },
    ];

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces,
      parse: parsed.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");

    expect(observed.value.hits).toEqual([]);
  });

  it("observes nested and rest binding names without treating property keys or omitted entries as bindings", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const repository: WalkerRepository = {
      files: [filePath.value],
      readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    };
    const source =
      "const { data: accountData, profile: { body }, ...payload } = response;\nconst [, info, ...details] = records;\n";
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;
    const prepared = check.createPreparedCheck({ bindings: [binding], repository, syntaxApi });
    assert(prepared.outcome === "ok");
    const readText: WalkerFile["readText"] = () => ({ outcome: "ok", value: source });
    const pieces = [
      {
        modulePath: "/pieces/shorthand-name/identifier-names/identifier-names.ts",
        bindings: [binding],
        check: prepared.value,
      },
    ];

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces,
      parse: parsed.value,
      escapes: [],
    });
    assert(observed.outcome === "ok");

    expect(observed.value.hits).toEqual([
      {
        file: FILE,
        check: ADDRESS,
        anchor: { line: 1, column: 38 },
        snippet: "body }, ...payload } = response; const [, info, ...details] = records; ",
      },
      {
        file: FILE,
        check: ADDRESS,
        anchor: { line: 1, column: 49 },
        snippet: "payload } = response; const [, info, ...details] = records; ",
      },
      {
        file: filePath.value,
        check: ADDRESS,
        anchor: { line: 2, column: 9 },
        snippet: "info, ...details] = records; ",
      },
      {
        file: filePath.value,
        check: ADDRESS,
        anchor: { line: 2, column: 18 },
        snippet: "details] = records; ",
      },
    ]);
  });

  it("preserves declaration grouping when a default initializer contains a nested declaration", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const repository: WalkerRepository = {
      files: [filePath.value],
      readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    };
    const source =
      "const { data = (() => { const result = 1; return result; })(), body } = report;\n";
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;
    const prepared = check.createPreparedCheck({ bindings: [binding], repository, syntaxApi });
    assert(prepared.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    const pieces = [
      {
        modulePath: "/pieces/shorthand-name/identifier-names/identifier-names.ts",
        bindings: [binding],
        check: prepared.value,
      },
    ];

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces,
      parse: parsed.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");

    expect(observed.value.hits).toEqual([
      {
        file: FILE,
        check: ADDRESS,
        anchor: { line: 1, column: 8 },
        snippet: "data = (() => { const result = 1; return result; })(), body } = report; ",
      },
      {
        file: FILE,
        check: ADDRESS,
        anchor: { line: 1, column: 63 },
        snippet: "body } = report; ",
      },
      {
        file: FILE,
        check: ADDRESS,
        anchor: { line: 1, column: 30 },
        snippet: "result = 1; return result; })(), body } = report; ",
      },
    ]);
  });

  it("retains the existing eighty-character naming snippet and ellipsis", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const repository: WalkerRepository = {
      files: [filePath.value],
      readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    };
    const source =
      "const data = 'abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz';\n";
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;
    const prepared = check.createPreparedCheck({ bindings: [binding], repository, syntaxApi });
    assert(prepared.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    const pieces = [
      {
        modulePath: "/pieces/shorthand-name/identifier-names/identifier-names.ts",
        bindings: [binding],
        check: prepared.value,
      },
    ];

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces,
      parse: parsed.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");

    expect(observed.value.hits).toEqual([
      {
        file: FILE,
        check: ADDRESS,
        anchor: { line: 1, column: 6 },
        snippet:
          "data = 'abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrst…",
      },
    ]);
  });
});
