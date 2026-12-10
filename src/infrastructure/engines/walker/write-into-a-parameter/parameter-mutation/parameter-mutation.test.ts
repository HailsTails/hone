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
import { check } from "./parameter-mutation.ts";

const EMPTY_DISK = textsDisk({ root: "/repo", texts: {} });
const parsed = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

const FILE = "src/mutation.ts";
const ADDRESS: CheckAddressText = "write-into-a-parameter#parameter-mutation";
const CLAUSE = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-44",
  checkSettings: {},
  settings: { module: "parameter-mutation.ts" },
} satisfies Omit<CheckBinding, "edition">;

describe("CD44 existing parameter mutation capability", () => {
  it("runs on the TypeScript 6 line from the development install", () => {
    assert(parsed.outcome === "ok");
    expect(parsed.value.syntaxApi.version).toMatch(/^6\./);
  });

  it.each([
    { name: "ordinary source", fileName: "src/mutation.ts" },
    { name: "TSX source", fileName: "src/view.tsx" },
    { name: "test source", fileName: "src/view.test.ts" },
    { name: "declaration source", fileName: "src/view.d.ts" },
    { name: "physical script", fileName: "scripts/task.ts" },
    { name: "nested root-only directory", fileName: "src/vendor/view.ts" },
  ])("admits $name without requesting text", ({ fileName }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    assert(parsed.outcome === "ok");
    const prepared = check.createCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [file],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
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
    const readText = vi.fn<WalkerFile["readText"]>();

    const admitted = prepared.value.createFileCheck({ file, readText });

    expect(admitted).toMatchObject({ outcome: "ok", value: { kind: "syntax" } });
    expect(readText).not.toHaveBeenCalled();
  });

  it.each([
    { name: "non-TypeScript union candidate", fileName: "src/view.test.js" },
    { name: "all-depth excluded directory", fileName: "src/node_modules/view.ts" },
    { name: "root-only excluded directory", fileName: "vendor/view.ts" },
  ])("excludes $name without requesting text", ({ fileName }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    assert(parsed.outcome === "ok");
    const prepared = check.createCheck({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [file],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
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
    const readText = vi.fn<WalkerFile["readText"]>();

    const excluded = prepared.value.createFileCheck({ file, readText });

    expect(excluded).toEqual({ outcome: "ok", value: { kind: "skipped" } });
    expect(readText).not.toHaveBeenCalled();
  });

  it("activates later destructured names before an earlier parameter initializer", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const clause: CheckBinding = { ...CLAUSE, edition: firstEdition.value };
    const source = "function f(first = (later.x = 1), { later }) { later.y = 2; }";
    assert(parsed.outcome === "ok");
    const prepared = check.createCheck({
      bindings: [clause],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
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
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [
        {
          modulePath: "/install/mechanisms/audit/CD-44/parameter-mutation.ts",
          bindings: [clause],
          check: prepared.value,
        },
      ],
      parse: parsed.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");

    expect(observed.value.hits).toEqual([
      {
        file: FILE,
        check: ADDRESS,
        anchor: { line: 1, column: 20 },
        snippet: "later.x = 1), { later }) { later.y = 2; }",
      },
      {
        file: FILE,
        check: ADDRESS,
        anchor: { line: 1, column: 47 },
        snippet: "later.y = 2; }",
      },
    ]);

    const finished = prepared.value.readHits();

    expect(finished).toEqual({ outcome: "ok", value: [] });
  });

  it("retains outer names inside an arrow and removes its inner names on leave", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const clause: CheckBinding = { ...CLAUSE, edition: firstEdition.value };
    const source =
      "function f(outer) { const inner = (local) => { outer.x = 1; local.y = 2; }; outer.z = 3; local.z = 4; }";
    assert(parsed.outcome === "ok");
    const prepared = check.createCheck({
      bindings: [clause],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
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
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [
        {
          modulePath: "/install/mechanisms/audit/CD-44/parameter-mutation.ts",
          bindings: [clause],
          check: prepared.value,
        },
      ],
      parse: parsed.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");

    expect(observed.value.hits).toEqual([
      {
        file: FILE,
        check: ADDRESS,
        anchor: { line: 1, column: 47 },
        snippet: "outer.x = 1; local.y = 2; }; outer.z = 3; local.z = 4; }",
      },
      {
        file: FILE,
        check: ADDRESS,
        anchor: { line: 1, column: 60 },
        snippet: "local.y = 2; }; outer.z = 3; local.z = 4; }",
      },
      {
        file: filePath.value,
        check: ADDRESS,
        anchor: { line: 1, column: 76 },
        snippet: "outer.z = 3; local.z = 4; }",
      },
    ]);
  });

  it("uses nested renamed, array and rest bindings while retaining the unbound property-key gap", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const clause: CheckBinding = { ...CLAUSE, edition: firstEdition.value };
    const source =
      "function f({ key: { input } }, [, item, ...rest]) { input.x = 1; item.push(1); rest.sort(); key.x = 2; }";
    assert(parsed.outcome === "ok");
    const prepared = check.createCheck({
      bindings: [clause],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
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
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [
        {
          modulePath: "/install/mechanisms/audit/CD-44/parameter-mutation.ts",
          bindings: [clause],
          check: prepared.value,
        },
      ],
      parse: parsed.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");

    expect(observed.value.hits).toEqual([
      {
        file: FILE,
        check: ADDRESS,
        anchor: { line: 1, column: 52 },
        snippet: "input.x = 1; item.push(1); rest.sort(); key.x = 2; }",
      },
      {
        file: FILE,
        check: ADDRESS,
        anchor: { line: 1, column: 65 },
        snippet: "item.push(1); rest.sort(); key.x = 2; }",
      },
      {
        file: FILE,
        check: ADDRESS,
        anchor: { line: 1, column: 79 },
        snippet: "rest.sort(); key.x = 2; }",
      },
    ]);
  });

  it("retains property and element access roots for equals and delete", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const clause: CheckBinding = { ...CLAUSE, edition: firstEdition.value };
    const source = "function f(input) { input.deep[0].x = 1; delete input.deep[0].x; }";
    assert(parsed.outcome === "ok");
    const prepared = check.createCheck({
      bindings: [clause],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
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
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [
        {
          modulePath: "/install/mechanisms/audit/CD-44/parameter-mutation.ts",
          bindings: [clause],
          check: prepared.value,
        },
      ],
      parse: parsed.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");

    expect(observed.value.hits).toEqual([
      {
        file: FILE,
        check: ADDRESS,
        anchor: { line: 1, column: 20 },
        snippet: "input.deep[0].x = 1; delete input.deep[0].x; }",
      },
      {
        file: FILE,
        check: ADDRESS,
        anchor: { line: 1, column: 41 },
        snippet: "delete input.deep[0].x; }",
      },
    ]);
  });

  it("keeps direct, compound, computed-method and alias mutations outside the existing predicate", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const clause: CheckBinding = { ...CLAUSE, edition: firstEdition.value };
    const source =
      "function f(input) { input = other; input.x += 1; input.x++; delete input; input['push'](1); input.set('k', 1); const copy = input; copy.x = 2; (input).x = 3; }";
    assert(parsed.outcome === "ok");
    const prepared = check.createCheck({
      bindings: [clause],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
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
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [
        {
          modulePath: "/install/mechanisms/audit/CD-44/parameter-mutation.ts",
          bindings: [clause],
          check: prepared.value,
        },
      ],
      parse: parsed.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");

    expect(observed.value.hits).toEqual([]);
  });

  it("preserves the eighty-character source snippet at a mutation node", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const clause: CheckBinding = { ...CLAUSE, edition: firstEdition.value };
    const source =
      "function f(input) { input.a = 1; }\n01234567890123456789012345678901234567890123456789012345678901234567890123456789";
    assert(parsed.outcome === "ok");
    const prepared = check.createCheck({
      bindings: [clause],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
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
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [
        {
          modulePath: "/install/mechanisms/audit/CD-44/parameter-mutation.ts",
          bindings: [clause],
          check: prepared.value,
        },
      ],
      parse: parsed.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");

    expect(observed.value.hits).toEqual([
      {
        file: FILE,
        check: ADDRESS,
        anchor: { line: 1, column: 20 },
        snippet:
          "input.a = 1; } 01234567890123456789012345678901234567890123456789012345678901234…",
      },
    ]);
  });
});
