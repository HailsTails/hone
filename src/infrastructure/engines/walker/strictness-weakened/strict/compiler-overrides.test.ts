import { assert, describe, expect, it, vi } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import type { JsoncParsePort } from "../../../../content-files/jsonc-parse.ts";
import { createDefaultJsoncParsePort } from "../../../../content-files/jsonc-parse.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { WalkerFile, WalkerRepository } from "../../runner/pieces/walker-piece.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import type {
  CompilerOptionsResolution,
  CompilerOptionsResolutionOf,
  OptionSettings,
} from "./compiler-options-resolution.ts";
import { createCompilerOverridesCheck } from "./compiler-overrides.ts";

const EMPTY_DISK = textsDisk({ root: "/repo", texts: {} });
const TEST_FILES: WalkerRepository["testFiles"] = {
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

const FILE = "tsconfig.json";
const FILE_ANCHOR = { line: 1, column: 0 } as const;
const SOURCE = '{"compilerOptions":{"strict":true}}';
const STRICT: CheckAddressText = "strictness-weakened#strict";
const UNCHECKED: CheckAddressText = "strictness-weakened#no-unchecked-indexed-access";
const EXACT: CheckAddressText = "strictness-weakened#exact-optional-property-types";
const OVERRIDE: CheckAddressText = "strictness-weakened#no-implicit-override";
const FALLTHROUGH: CheckAddressText = "strictness-weakened#no-fallthrough-cases-in-switch";
const PROPERTY: CheckAddressText = "strictness-weakened#no-property-access-from-index-signature";
const CATCH: CheckAddressText = "strictness-weakened#use-unknown-in-catch-variables";
const STRICT_CLAUSE = {
  address: STRICT,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-3",
  settingValues: {},
  settings: { module: "compiler-overrides.ts" },
} satisfies Omit<CheckBinding, "edition">;
const UNCHECKED_CLAUSE = {
  address: UNCHECKED,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-3",
  settingValues: {},
  settings: { module: "compiler-overrides.ts" },
} satisfies Omit<CheckBinding, "edition">;
const EXACT_CLAUSE = {
  address: EXACT,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-3",
  settingValues: {},
  settings: { module: "compiler-overrides.ts" },
} satisfies Omit<CheckBinding, "edition">;
const OVERRIDE_CLAUSE = {
  address: OVERRIDE,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-3",
  settingValues: {},
  settings: { module: "compiler-overrides.ts" },
} satisfies Omit<CheckBinding, "edition">;
const FALLTHROUGH_CLAUSE = {
  address: FALLTHROUGH,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-3",
  settingValues: {},
  settings: { module: "compiler-overrides.ts" },
} satisfies Omit<CheckBinding, "edition">;
const PROPERTY_CLAUSE = {
  address: PROPERTY,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-3",
  settingValues: {},
  settings: { module: "compiler-overrides.ts" },
} satisfies Omit<CheckBinding, "edition">;
const CATCH_CLAUSE = {
  address: CATCH,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-3",
  settingValues: {},
  settings: { module: "compiler-overrides.ts" },
} satisfies Omit<CheckBinding, "edition">;

describe("the syntax API these cases run over", () => {
  it("is the current TypeScript line from the development install", () => {
    assert(loadedParsePort.outcome === "ok");

    expect(loadedParsePort.value.syntaxApi.version).toMatch(/^6\./);
  });
});

describe("CD3 existing explicit compiler overrides", () => {
  it("returns the selected flags in legacy policy order, not in binding or source order", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source =
      '{"compilerOptions":{"useUnknownInCatchVariables":false,"noUncheckedIndexedAccess":false,"strict":true}}';
    const parse = vi.fn<JsoncParsePort<unknown>["parse"]>().mockReturnValue({
      outcome: "ok",
      value: {
        compilerOptions: {
          useUnknownInCatchVariables: false,
          noUncheckedIndexedAccess: false,
          strict: true,
        },
      },
    });
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: { parse },
      resolutionOf: vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
        resolve: vi.fn<CompilerOptionsResolution["resolve"]>(),
        readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
      }),
    }).createPreparedCheck({
      bindings: [
        { ...CATCH_CLAUSE, edition: firstEdition.value },
        { ...UNCHECKED_CLAUSE, edition: firstEdition.value },
        { ...STRICT_CLAUSE, edition: firstEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = prepared.value.createFileCheck({ file: filePath.value, readText });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [
          { check: STRICT, anchor: FILE_ANCHOR, snippet: "compilerOptions.strict = true" },
          {
            check: UNCHECKED,
            anchor: FILE_ANCHOR,
            snippet: "compilerOptions.noUncheckedIndexedAccess = false",
          },
          {
            check: CATCH,
            anchor: FILE_ANCHOR,
            snippet: "compilerOptions.useUnknownInCatchVariables = false",
          },
        ],
      },
    });
  });

  it("reads and parses the config once for every binding, and finishes with nothing left", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = '{"compilerOptions":{}}';
    const parse = vi
      .fn<JsoncParsePort<unknown>["parse"]>()
      .mockReturnValue({ outcome: "ok", value: { compilerOptions: {} } });
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: { parse },
      resolutionOf: vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
        resolve: vi.fn<CompilerOptionsResolution["resolve"]>(),
        readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
      }),
    }).createPreparedCheck({
      bindings: [
        { ...STRICT_CLAUSE, edition: firstEdition.value },
        { ...UNCHECKED_CLAUSE, edition: firstEdition.value },
        { ...EXACT_CLAUSE, edition: firstEdition.value },
        { ...OVERRIDE_CLAUSE, edition: firstEdition.value },
        { ...FALLTHROUGH_CLAUSE, edition: firstEdition.value },
        { ...PROPERTY_CLAUSE, edition: firstEdition.value },
        { ...CATCH_CLAUSE, edition: firstEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = prepared.value.createFileCheck({ file: filePath.value, readText });

    const finished = prepared.value.readHits();

    expect(observed).toEqual({ outcome: "ok", value: { kind: "complete", hits: [] } });
    expect(readText).toHaveBeenCalledExactlyOnceWith();
    expect(parse).toHaveBeenCalledExactlyOnceWith({ source });
    expect(finished).toEqual({ outcome: "ok", value: [] });
  });

  it("ignores an unselected present flag and a selected absent flag without evaluating inheritance", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const parse = vi.fn<JsoncParsePort<unknown>["parse"]>().mockReturnValue({
      outcome: "ok",
      value: {
        extends: "../tsconfig.base.json",
        compilerOptions: { strict: true, useUnknownInCatchVariables: false, outDir: "dist" },
      },
    });
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: SOURCE });
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: { parse },
      resolutionOf: vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
        resolve: vi.fn<CompilerOptionsResolution["resolve"]>(),
        readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
      }),
    }).createPreparedCheck({
      bindings: [
        { ...STRICT_CLAUSE, edition: firstEdition.value },
        { ...UNCHECKED_CLAUSE, edition: firstEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck({ file: filePath.value, readText });

    expect(preparedFile).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [{ check: STRICT, anchor: FILE_ANCHOR, snippet: "compilerOptions.strict = true" }],
      },
    });
    expect(readText).toHaveBeenCalledTimes(1);
    expect(parse).toHaveBeenCalledExactlyOnceWith({ source: SOURCE });
  });

  it.each([
    {
      option: "strict",
      compilerOptions: { strict: null },
      check: STRICT,
      snippet: "compilerOptions.strict = null",
    },
    {
      option: "noUncheckedIndexedAccess",
      compilerOptions: { noUncheckedIndexedAccess: ["inherited"] },
      check: UNCHECKED,
      snippet: 'compilerOptions.noUncheckedIndexedAccess = ["inherited"]',
    },
    {
      option: "exactOptionalPropertyTypes",
      compilerOptions: { exactOptionalPropertyTypes: { mode: "same" } },
      check: EXACT,
      snippet: 'compilerOptions.exactOptionalPropertyTypes = {"mode":"same"}',
    },
    {
      option: "noImplicitOverride",
      compilerOptions: { noImplicitOverride: "inherited" },
      check: OVERRIDE,
      snippet: 'compilerOptions.noImplicitOverride = "inherited"',
    },
    {
      option: "noFallthroughCasesInSwitch",
      compilerOptions: { noFallthroughCasesInSwitch: 0 },
      check: FALLTHROUGH,
      snippet: "compilerOptions.noFallthroughCasesInSwitch = 0",
    },
  ])(
    "retains a presence-only observation for $option set to a value that isn't a boolean",
    ({ compilerOptions, check, snippet }) => {
      const filePath = createRepoPath(FILE);
      assert(filePath.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const parse = vi
        .fn<JsoncParsePort<unknown>["parse"]>()
        .mockReturnValue({ outcome: "ok", value: { compilerOptions } });
      const readText = vi
        .fn<WalkerFile["readText"]>()
        .mockReturnValue({ outcome: "ok", value: SOURCE });
      assert(loadedParsePort.outcome === "ok");
      const prepared = createCompilerOverridesCheck({
        jsonc: { parse },
        resolutionOf: vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
          resolve: vi.fn<CompilerOptionsResolution["resolve"]>(),
          readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
        }),
      }).createPreparedCheck({
        bindings: [
          { ...STRICT_CLAUSE, edition: firstEdition.value },
          { ...UNCHECKED_CLAUSE, edition: firstEdition.value },
          { ...EXACT_CLAUSE, edition: firstEdition.value },
          { ...OVERRIDE_CLAUSE, edition: firstEdition.value },
          { ...FALLTHROUGH_CLAUSE, edition: firstEdition.value },
          { ...PROPERTY_CLAUSE, edition: firstEdition.value },
          { ...CATCH_CLAUSE, edition: firstEdition.value },
        ],
        repository: {
          files: [filePath.value],
          readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
          disk: EMPTY_DISK,
          testFiles: TEST_FILES,
          readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        },
        syntaxApi: loadedParsePort.value.syntaxApi,
      });
      assert(prepared.outcome === "ok");

      const preparedFile = prepared.value.createFileCheck({ file: filePath.value, readText });

      expect(preparedFile).toEqual({
        outcome: "ok",
        value: { kind: "complete", hits: [{ check, anchor: FILE_ANCHOR, snippet }] },
      });
      expect(parse).toHaveBeenCalledExactlyOnceWith({ source: SOURCE });
    },
  );

  it.each([
    { name: "missing compilerOptions", config: { extends: "../tsconfig.base.json" } },
    { name: "empty compilerOptions", config: { compilerOptions: {} } },
    {
      name: "unrelated options",
      config: { compilerOptions: { outDir: "dist", declaration: true } },
    },
  ])("completes a valid config with $name without findings", ({ config }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const parse = vi
      .fn<JsoncParsePort<unknown>["parse"]>()
      .mockReturnValue({ outcome: "ok", value: config });
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: SOURCE });
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: { parse },
      resolutionOf: vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
        resolve: vi.fn<CompilerOptionsResolution["resolve"]>(),
        readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
      }),
    }).createPreparedCheck({
      bindings: [
        { ...STRICT_CLAUSE, edition: firstEdition.value },
        { ...UNCHECKED_CLAUSE, edition: firstEdition.value },
        { ...EXACT_CLAUSE, edition: firstEdition.value },
        { ...OVERRIDE_CLAUSE, edition: firstEdition.value },
        { ...FALLTHROUGH_CLAUSE, edition: firstEdition.value },
        { ...PROPERTY_CLAUSE, edition: firstEdition.value },
        { ...CATCH_CLAUSE, edition: firstEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck({ file: filePath.value, readText });

    expect(preparedFile).toEqual({
      outcome: "ok",
      value: { kind: "complete", hits: [] },
    });
    expect(readText).toHaveBeenCalledExactlyOnceWith();
    expect(parse).toHaveBeenCalledExactlyOnceWith({ source: SOURCE });
  });

  it("propagates an affected config read failure before parsing", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const failure = {
      outcome: "failed",
      error: { kind: "file-unreadable", file: filePath.value, detail: "fixture read refused" },
    };
    const readText = vi.fn<WalkerFile["readText"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "file-unreadable", file: filePath.value, detail: "fixture read refused" },
    });
    const parse = vi.fn<JsoncParsePort<unknown>["parse"]>();
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: { parse },
      resolutionOf: vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
        resolve: vi.fn<CompilerOptionsResolution["resolve"]>(),
        readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
      }),
    }).createPreparedCheck({
      bindings: [
        { ...STRICT_CLAUSE, edition: firstEdition.value },
        { ...UNCHECKED_CLAUSE, edition: firstEdition.value },
        { ...EXACT_CLAUSE, edition: firstEdition.value },
        { ...OVERRIDE_CLAUSE, edition: firstEdition.value },
        { ...FALLTHROUGH_CLAUSE, edition: firstEdition.value },
        { ...PROPERTY_CLAUSE, edition: firstEdition.value },
        { ...CATCH_CLAUSE, edition: firstEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck({ file: filePath.value, readText });

    expect(preparedFile).toEqual(failure);
    expect(readText).toHaveBeenCalledExactlyOnceWith();
    expect(parse).not.toHaveBeenCalled();
  });

  it("attributes a parser refusal to this config while preserving its detail", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const parse = vi.fn<JsoncParsePort<unknown>["parse"]>().mockReturnValue({
      outcome: "failed",
      error: { detail: "fixture parser refused original input" },
    });
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: SOURCE });
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: { parse },
      resolutionOf: vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
        resolve: vi.fn<CompilerOptionsResolution["resolve"]>(),
        readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
      }),
    }).createPreparedCheck({
      bindings: [
        { ...STRICT_CLAUSE, edition: firstEdition.value },
        { ...UNCHECKED_CLAUSE, edition: firstEdition.value },
        { ...EXACT_CLAUSE, edition: firstEdition.value },
        { ...OVERRIDE_CLAUSE, edition: firstEdition.value },
        { ...FALLTHROUGH_CLAUSE, edition: firstEdition.value },
        { ...PROPERTY_CLAUSE, edition: firstEdition.value },
        { ...CATCH_CLAUSE, edition: firstEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck({ file: filePath.value, readText });

    expect(preparedFile).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unparseable",
        file: FILE,
        detail: "fixture parser refused original input",
      },
    });
    expect(parse).toHaveBeenCalledExactlyOnceWith({ source: SOURCE });
  });

  it.each([
    { name: "null root", config: null },
    { name: "array root", config: [] },
    { name: "scalar root", config: "config" },
    { name: "null compilerOptions", config: { compilerOptions: null } },
    { name: "array compilerOptions", config: { compilerOptions: [] } },
    { name: "scalar compilerOptions", config: { compilerOptions: "strict" } },
  ])("refuses $name as an affected unparseable file", ({ config }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const parse = vi
      .fn<JsoncParsePort<unknown>["parse"]>()
      .mockReturnValue({ outcome: "ok", value: config });
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: SOURCE });
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: { parse },
      resolutionOf: vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
        resolve: vi.fn<CompilerOptionsResolution["resolve"]>(),
        readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
      }),
    }).createPreparedCheck({
      bindings: [
        { ...STRICT_CLAUSE, edition: firstEdition.value },
        { ...UNCHECKED_CLAUSE, edition: firstEdition.value },
        { ...EXACT_CLAUSE, edition: firstEdition.value },
        { ...OVERRIDE_CLAUSE, edition: firstEdition.value },
        { ...FALLTHROUGH_CLAUSE, edition: firstEdition.value },
        { ...PROPERTY_CLAUSE, edition: firstEdition.value },
        { ...CATCH_CLAUSE, edition: firstEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck({ file: filePath.value, readText });

    expect(preparedFile).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unparseable",
        file: FILE,
        detail: expect.stringMatching(/\S/),
      },
    });
    expect(parse).toHaveBeenCalledExactlyOnceWith({ source: SOURCE });
  });

  it.each([
    { name: "root config", fileName: "tsconfig.json" },
    { name: "nested package config", fileName: "packages/app/tsconfig.json" },
    { name: "physical script config", fileName: "scripts/tsconfig.json" },
    { name: "nested root-only directory config", fileName: "src/vendor/tsconfig.json" },
  ])("admits $name from the supplied candidate population", ({ fileName }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    const parse = vi
      .fn<JsoncParsePort<unknown>["parse"]>()
      .mockReturnValue({ outcome: "ok", value: {} });
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: SOURCE });
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: { parse },
      resolutionOf: vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
        resolve: vi.fn<CompilerOptionsResolution["resolve"]>(),
        readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
      }),
    }).createPreparedCheck({
      bindings: [
        { ...STRICT_CLAUSE, edition: firstEdition.value },
        { ...UNCHECKED_CLAUSE, edition: firstEdition.value },
        { ...EXACT_CLAUSE, edition: firstEdition.value },
        { ...OVERRIDE_CLAUSE, edition: firstEdition.value },
        { ...FALLTHROUGH_CLAUSE, edition: firstEdition.value },
        { ...PROPERTY_CLAUSE, edition: firstEdition.value },
        { ...CATCH_CLAUSE, edition: firstEdition.value },
      ],
      repository: {
        files: [file],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck({ file, readText });

    expect(preparedFile).toEqual({
      outcome: "ok",
      value: { kind: "complete", hits: [] },
    });
    expect(readText).toHaveBeenCalledExactlyOnceWith();
    expect(parse).toHaveBeenCalledExactlyOnceWith({ source: SOURCE });
  });

  it.each([
    { name: "different basename", fileName: "tsconfig.base.json" },
    { name: "different basename case", fileName: "packages/app/TSConfig.json" },
    { name: "non-config union candidate", fileName: "src/example.ts" },
    { name: "all-depth excluded directory", fileName: "src/node_modules/tsconfig.json" },
    { name: "root-only excluded directory", fileName: "vendor/tsconfig.json" },
  ])("excludes $name without reading or parsing", ({ fileName }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    const parse = vi.fn<JsoncParsePort<unknown>["parse"]>();
    const readText = vi.fn<WalkerFile["readText"]>();
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: { parse },
      resolutionOf: vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
        resolve: vi.fn<CompilerOptionsResolution["resolve"]>(),
        readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
      }),
    }).createPreparedCheck({
      bindings: [
        { ...STRICT_CLAUSE, edition: firstEdition.value },
        { ...UNCHECKED_CLAUSE, edition: firstEdition.value },
        { ...EXACT_CLAUSE, edition: firstEdition.value },
        { ...OVERRIDE_CLAUSE, edition: firstEdition.value },
        { ...FALLTHROUGH_CLAUSE, edition: firstEdition.value },
        { ...PROPERTY_CLAUSE, edition: firstEdition.value },
        { ...CATCH_CLAUSE, edition: firstEdition.value },
      ],
      repository: {
        files: [file],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck({ file, readText });

    expect(preparedFile).toEqual({
      outcome: "ok",
      value: { kind: "skipped" },
    });
    expect(readText).not.toHaveBeenCalled();
    expect(parse).not.toHaveBeenCalled();
  });
});

const JSONC = createDefaultJsoncParsePort({ trailingCommas: "refused" });

const UNSET: OptionSettings = {
  strict: "unset",
  noUncheckedIndexedAccess: "unset",
  exactOptionalPropertyTypes: "unset",
  noImplicitOverride: "unset",
  noFallthroughCasesInSwitch: "unset",
  noPropertyAccessFromIndexSignature: "unset",
  useUnknownInCatchVariables: "unset",
};

const ALL_ON = {
  strict: "on",
  noUncheckedIndexedAccess: "on",
  exactOptionalPropertyTypes: "on",
  noImplicitOverride: "on",
  noFallthroughCasesInSwitch: "on",
  noPropertyAccessFromIndexSignature: "on",
  useUnknownInCatchVariables: "on",
} as const;

const ALL_OFF = {
  strict: "off",
  noUncheckedIndexedAccess: "off",
  exactOptionalPropertyTypes: "off",
  noImplicitOverride: "off",
  noFallthroughCasesInSwitch: "off",
  noPropertyAccessFromIndexSignature: "off",
  useUnknownInCatchVariables: "off",
} as const;

const createWalkerFile = (request: {
  readonly file: RepoPath;
  readonly source: string;
}): WalkerFile => ({
  file: request.file,
  readText: () => ({ outcome: "ok", value: request.source }),
});

const EXTENDING_SOURCE =
  '{ "extends": "./tsconfig.base.json", "compilerOptions": { "outDir": "dist" } }';

describe("CD3 in either edition", () => {
  it.each([
    {
      edition: "1",
      option: "strict",
      source: '{ "compilerOptions": { "strict": true } }',
      check: STRICT,
      snippet: "compilerOptions.strict = true",
    },
    {
      edition: "1",
      option: "noUncheckedIndexedAccess",
      source: '{ "compilerOptions": { "noUncheckedIndexedAccess": false } }',
      check: UNCHECKED,
      snippet: "compilerOptions.noUncheckedIndexedAccess = false",
    },
    {
      edition: "1",
      option: "exactOptionalPropertyTypes",
      source: '{ "compilerOptions": { "exactOptionalPropertyTypes": true } }',
      check: EXACT,
      snippet: "compilerOptions.exactOptionalPropertyTypes = true",
    },
    {
      edition: "1",
      option: "noImplicitOverride",
      source: '{ "compilerOptions": { "noImplicitOverride": true } }',
      check: OVERRIDE,
      snippet: "compilerOptions.noImplicitOverride = true",
    },
    {
      edition: "1",
      option: "noFallthroughCasesInSwitch",
      source: '{ "compilerOptions": { "noFallthroughCasesInSwitch": true } }',
      check: FALLTHROUGH,
      snippet: "compilerOptions.noFallthroughCasesInSwitch = true",
    },
    {
      edition: "1",
      option: "noPropertyAccessFromIndexSignature",
      source: '{ "compilerOptions": { "noPropertyAccessFromIndexSignature": true } }',
      check: PROPERTY,
      snippet: "compilerOptions.noPropertyAccessFromIndexSignature = true",
    },
    {
      edition: "1",
      option: "useUnknownInCatchVariables",
      source: '{ "compilerOptions": { "useUnknownInCatchVariables": true } }',
      check: CATCH,
      snippet: "compilerOptions.useUnknownInCatchVariables = true",
    },
    {
      edition: "2",
      option: "strict",
      source: '{ "compilerOptions": { "strict": true } }',
      check: STRICT,
      snippet: "compilerOptions.strict = true",
    },
    {
      edition: "2",
      option: "noUncheckedIndexedAccess",
      source: '{ "compilerOptions": { "noUncheckedIndexedAccess": false } }',
      check: UNCHECKED,
      snippet: "compilerOptions.noUncheckedIndexedAccess = false",
    },
    {
      edition: "2",
      option: "exactOptionalPropertyTypes",
      source: '{ "compilerOptions": { "exactOptionalPropertyTypes": true } }',
      check: EXACT,
      snippet: "compilerOptions.exactOptionalPropertyTypes = true",
    },
    {
      edition: "2",
      option: "noImplicitOverride",
      source: '{ "compilerOptions": { "noImplicitOverride": true } }',
      check: OVERRIDE,
      snippet: "compilerOptions.noImplicitOverride = true",
    },
    {
      edition: "2",
      option: "noFallthroughCasesInSwitch",
      source: '{ "compilerOptions": { "noFallthroughCasesInSwitch": true } }',
      check: FALLTHROUGH,
      snippet: "compilerOptions.noFallthroughCasesInSwitch = true",
    },
    {
      edition: "2",
      option: "noPropertyAccessFromIndexSignature",
      source: '{ "compilerOptions": { "noPropertyAccessFromIndexSignature": true } }',
      check: PROPERTY,
      snippet: "compilerOptions.noPropertyAccessFromIndexSignature = true",
    },
    {
      edition: "2",
      option: "useUnknownInCatchVariables",
      source: '{ "compilerOptions": { "useUnknownInCatchVariables": true } }',
      check: CATCH,
      snippet: "compilerOptions.useUnknownInCatchVariables = true",
    },
  ] as const)(
    "flags $option, which a tsconfig.json sets itself, under edition $edition",
    ({ edition, source, check, snippet }) => {
      const filePath = createRepoPath(FILE);
      assert(filePath.outcome === "ok");
      const rowEdition = createEdition(edition);
      assert(rowEdition.outcome === "ok");
      assert(loadedParsePort.outcome === "ok");
      const prepared = createCompilerOverridesCheck({
        jsonc: JSONC,
        resolutionOf: vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
          resolve: vi
            .fn<CompilerOptionsResolution["resolve"]>()
            .mockReturnValue({ kind: "resolved", effective: ALL_ON, bases: [] }),
          readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
        }),
      }).createPreparedCheck({
        bindings: [
          { ...STRICT_CLAUSE, edition: rowEdition.value },
          { ...UNCHECKED_CLAUSE, edition: rowEdition.value },
          { ...EXACT_CLAUSE, edition: rowEdition.value },
          { ...OVERRIDE_CLAUSE, edition: rowEdition.value },
          { ...FALLTHROUGH_CLAUSE, edition: rowEdition.value },
          { ...PROPERTY_CLAUSE, edition: rowEdition.value },
          { ...CATCH_CLAUSE, edition: rowEdition.value },
        ],
        repository: {
          files: [filePath.value],
          readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
          disk: EMPTY_DISK,
          testFiles: TEST_FILES,
          readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        },
        syntaxApi: loadedParsePort.value.syntaxApi,
      });
      assert(prepared.outcome === "ok");

      const preparedFile = prepared.value.createFileCheck(
        createWalkerFile({ file: filePath.value, source }),
      );

      expect(preparedFile).toEqual({
        outcome: "ok",
        value: { kind: "complete", hits: [{ check, anchor: FILE_ANCHOR, snippet }] },
      });
    },
  );

  it.each([{ edition: "1" }, { edition: "2" }] as const)(
    "resolves nothing for a tsconfig.json that sets every selected option itself under edition $edition",
    ({ edition }) => {
      const filePath = createRepoPath(FILE);
      assert(filePath.outcome === "ok");
      const rowEdition = createEdition(edition);
      assert(rowEdition.outcome === "ok");
      const everyOptionSource =
        '{ "compilerOptions": { "strict": true, "noUncheckedIndexedAccess": false, "exactOptionalPropertyTypes": true, "noImplicitOverride": true, "noFallthroughCasesInSwitch": true, "noPropertyAccessFromIndexSignature": true, "useUnknownInCatchVariables": true } }';
      const resolve = vi
        .fn<CompilerOptionsResolution["resolve"]>()
        .mockReturnValue({ kind: "resolved", effective: ALL_ON, bases: [] });
      const resolutionOf = vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
        resolve,
        readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
      });
      assert(loadedParsePort.outcome === "ok");
      const prepared = createCompilerOverridesCheck({
        jsonc: JSONC,
        resolutionOf,
      }).createPreparedCheck({
        bindings: [
          { ...STRICT_CLAUSE, edition: rowEdition.value },
          { ...UNCHECKED_CLAUSE, edition: rowEdition.value },
          { ...EXACT_CLAUSE, edition: rowEdition.value },
          { ...OVERRIDE_CLAUSE, edition: rowEdition.value },
          { ...FALLTHROUGH_CLAUSE, edition: rowEdition.value },
          { ...PROPERTY_CLAUSE, edition: rowEdition.value },
          { ...CATCH_CLAUSE, edition: rowEdition.value },
        ],
        repository: {
          files: [filePath.value],
          readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
          disk: EMPTY_DISK,
          testFiles: TEST_FILES,
          readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        },
        syntaxApi: loadedParsePort.value.syntaxApi,
      });
      assert(prepared.outcome === "ok");

      prepared.value.createFileCheck(
        createWalkerFile({ file: filePath.value, source: everyOptionSource }),
      );

      expect(resolve).not.toHaveBeenCalled();
    },
  );

  it.each([{ edition: "1" }, { edition: "2" }] as const)(
    "skips a config not named tsconfig.json without resolving it under edition $edition",
    ({ edition }) => {
      const rowEdition = createEdition(edition);
      assert(rowEdition.outcome === "ok");
      const resolve = vi
        .fn<CompilerOptionsResolution["resolve"]>()
        .mockReturnValue({ kind: "resolved", effective: ALL_OFF, bases: [] });
      const resolutionOf = vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
        resolve,
        readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
      });
      const file = createRepoPath("tsconfig.base.json");
      assert(file.outcome === "ok");
      assert(loadedParsePort.outcome === "ok");
      const prepared = createCompilerOverridesCheck({
        jsonc: JSONC,
        resolutionOf,
      }).createPreparedCheck({
        bindings: [
          { ...STRICT_CLAUSE, edition: rowEdition.value },
          { ...UNCHECKED_CLAUSE, edition: rowEdition.value },
          { ...EXACT_CLAUSE, edition: rowEdition.value },
          { ...OVERRIDE_CLAUSE, edition: rowEdition.value },
          { ...FALLTHROUGH_CLAUSE, edition: rowEdition.value },
          { ...PROPERTY_CLAUSE, edition: rowEdition.value },
          { ...CATCH_CLAUSE, edition: rowEdition.value },
        ],
        repository: {
          files: [file.value],
          readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
          disk: EMPTY_DISK,
          testFiles: TEST_FILES,
          readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        },
        syntaxApi: loadedParsePort.value.syntaxApi,
      });
      assert(prepared.outcome === "ok");

      const preparedFile = prepared.value.createFileCheck({
        file: file.value,
        readText: () => ({ outcome: "ok", value: "{}" }),
      });

      expect(preparedFile).toEqual({ outcome: "ok", value: { kind: "skipped" } });
      expect(resolve).not.toHaveBeenCalled();
    },
  );
});

describe("CD3 edition 1", () => {
  it("leaves an option a tsconfig.json inherits unjudged, whatever the base turns off", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const resolve = vi.fn<CompilerOptionsResolution["resolve"]>().mockReturnValue({
      kind: "resolved",
      effective: ALL_OFF,
      bases: [{ file: "tsconfig.base.json", settings: ALL_OFF }],
    });
    const resolutionOf = vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
      resolve,
      readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
    });
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: JSONC,
      resolutionOf,
    }).createPreparedCheck({
      bindings: [
        { ...STRICT_CLAUSE, edition: firstEdition.value },
        { ...UNCHECKED_CLAUSE, edition: firstEdition.value },
        { ...EXACT_CLAUSE, edition: firstEdition.value },
        { ...OVERRIDE_CLAUSE, edition: firstEdition.value },
        { ...FALLTHROUGH_CLAUSE, edition: firstEdition.value },
        { ...PROPERTY_CLAUSE, edition: firstEdition.value },
        { ...CATCH_CLAUSE, edition: firstEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck(
      createWalkerFile({ file: filePath.value, source: EXTENDING_SOURCE }),
    );

    expect(preparedFile).toEqual({
      outcome: "ok",
      value: { kind: "complete", hits: [] },
    });
    expect(resolve).not.toHaveBeenCalled();
  });
});

describe("CD3 edition 2 judging the options a tsconfig.json resolves to", () => {
  it("passes a tsconfig.json whose resolved configuration turns every selected option on", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const resolve = vi.fn<CompilerOptionsResolution["resolve"]>().mockReturnValue({
      kind: "resolved",
      effective: ALL_ON,
      bases: [{ file: "tsconfig.base.json", settings: ALL_ON }],
    });
    const resolutionOf = vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
      resolve,
      readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
    });
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: JSONC,
      resolutionOf,
    }).createPreparedCheck({
      bindings: [
        { ...STRICT_CLAUSE, edition: secondEdition.value },
        { ...UNCHECKED_CLAUSE, edition: secondEdition.value },
        { ...EXACT_CLAUSE, edition: secondEdition.value },
        { ...OVERRIDE_CLAUSE, edition: secondEdition.value },
        { ...FALLTHROUGH_CLAUSE, edition: secondEdition.value },
        { ...PROPERTY_CLAUSE, edition: secondEdition.value },
        { ...CATCH_CLAUSE, edition: secondEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck(
      createWalkerFile({ file: filePath.value, source: EXTENDING_SOURCE }),
    );

    expect(preparedFile).toEqual({
      outcome: "ok",
      value: { kind: "complete", hits: [] },
    });
  });

  it("resolves the walked tsconfig.json once over the piece's syntax API and disk, however many bindings it judges", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const resolve = vi
      .fn<CompilerOptionsResolution["resolve"]>()
      .mockReturnValue({ kind: "resolved", effective: ALL_ON, bases: [] });
    const resolutionOf = vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
      resolve,
      readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
    });
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: JSONC,
      resolutionOf,
    }).createPreparedCheck({
      bindings: [
        { ...STRICT_CLAUSE, edition: secondEdition.value },
        { ...UNCHECKED_CLAUSE, edition: secondEdition.value },
        { ...EXACT_CLAUSE, edition: secondEdition.value },
        { ...OVERRIDE_CLAUSE, edition: secondEdition.value },
        { ...FALLTHROUGH_CLAUSE, edition: secondEdition.value },
        { ...PROPERTY_CLAUSE, edition: secondEdition.value },
        { ...CATCH_CLAUSE, edition: secondEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    prepared.value.createFileCheck(
      createWalkerFile({ file: filePath.value, source: EXTENDING_SOURCE }),
    );

    expect(resolutionOf).toHaveBeenCalledExactlyOnceWith({
      syntaxApi: loadedParsePort.value.syntaxApi,
      disk: EMPTY_DISK,
    });
    expect(resolve).toHaveBeenCalledExactlyOnceWith({ file: FILE });
  });

  it("names the bases that turn an inherited option off", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const resolve = vi.fn<CompilerOptionsResolution["resolve"]>().mockReturnValue({
      kind: "resolved",
      effective: { ...ALL_ON, noUncheckedIndexedAccess: "off" },
      bases: [
        { file: "tsconfig.base.json", settings: { ...UNSET, noUncheckedIndexedAccess: "on" } },
        { file: "configs/loose.json", settings: { ...UNSET, noUncheckedIndexedAccess: "off" } },
      ],
    });
    const resolutionOf = vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
      resolve,
      readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
    });
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: JSONC,
      resolutionOf,
    }).createPreparedCheck({
      bindings: [{ ...UNCHECKED_CLAUSE, edition: secondEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck(
      createWalkerFile({ file: filePath.value, source: EXTENDING_SOURCE }),
    );

    expect(preparedFile).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [
          {
            check: UNCHECKED,
            anchor: FILE_ANCHOR,
            snippet:
              "compilerOptions.noUncheckedIndexedAccess = false, inherited from configs/loose.json",
          },
        ],
      },
    });
  });

  it("names this file and every base an option is unset in when nothing turns it on", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const resolve = vi.fn<CompilerOptionsResolution["resolve"]>().mockReturnValue({
      kind: "resolved",
      effective: { ...ALL_ON, exactOptionalPropertyTypes: "off" },
      bases: [
        { file: "tsconfig.base.json", settings: { ...UNSET, strict: "on" } },
        { file: "node_modules/@tsconfig/node20/tsconfig.json", settings: UNSET },
      ],
    });
    const resolutionOf = vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
      resolve,
      readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
    });
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: JSONC,
      resolutionOf,
    }).createPreparedCheck({
      bindings: [{ ...EXACT_CLAUSE, edition: secondEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck(
      createWalkerFile({ file: filePath.value, source: EXTENDING_SOURCE }),
    );

    expect(preparedFile).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [
          {
            check: EXACT,
            anchor: FILE_ANCHOR,
            snippet:
              "compilerOptions.exactOptionalPropertyTypes unset here and in tsconfig.base.json, node_modules/@tsconfig/node20/tsconfig.json",
          },
        ],
      },
    });
  });
});

describe("CD3 edition 2 naming where an option is left unset or turned off", () => {
  it("says a tsconfig.json that leaves an option unset extends no base", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const resolve = vi.fn<CompilerOptionsResolution["resolve"]>().mockReturnValue({
      kind: "resolved",
      effective: { ...ALL_ON, noImplicitOverride: "off" },
      bases: [],
    });
    const resolutionOf = vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
      resolve,
      readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
    });
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: JSONC,
      resolutionOf,
    }).createPreparedCheck({
      bindings: [{ ...OVERRIDE_CLAUSE, edition: secondEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck(
      createWalkerFile({
        file: filePath.value,
        source: '{ "compilerOptions": { "outDir": "dist" } }',
      }),
    );

    expect(preparedFile).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [
          {
            check: OVERRIDE,
            anchor: FILE_ANCHOR,
            snippet: "compilerOptions.noImplicitOverride unset, and this file extends no base",
          },
        ],
      },
    });
  });

  it("names the base whose strict = false turns useUnknownInCatchVariables off", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const resolve = vi.fn<CompilerOptionsResolution["resolve"]>().mockReturnValue({
      kind: "resolved",
      effective: { ...ALL_ON, strict: "off", useUnknownInCatchVariables: "off" },
      bases: [{ file: "tsconfig.base.json", settings: { ...UNSET, strict: "off" } }],
    });
    const resolutionOf = vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
      resolve,
      readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
    });
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: JSONC,
      resolutionOf,
    }).createPreparedCheck({
      bindings: [{ ...CATCH_CLAUSE, edition: secondEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck(
      createWalkerFile({ file: filePath.value, source: EXTENDING_SOURCE }),
    );

    expect(preparedFile).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [
          {
            check: CATCH,
            anchor: FILE_ANCHOR,
            snippet:
              "compilerOptions.useUnknownInCatchVariables = false, inherited from tsconfig.base.json",
          },
        ],
      },
    });
  });

  it("names this file when its own strict = false turns useUnknownInCatchVariables off", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const resolve = vi.fn<CompilerOptionsResolution["resolve"]>().mockReturnValue({
      kind: "resolved",
      effective: { ...ALL_ON, strict: "off", useUnknownInCatchVariables: "off" },
      bases: [{ file: "tsconfig.base.json", settings: ALL_ON }],
    });
    const resolutionOf = vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
      resolve,
      readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
    });
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: JSONC,
      resolutionOf,
    }).createPreparedCheck({
      bindings: [
        { ...STRICT_CLAUSE, edition: secondEdition.value },
        { ...CATCH_CLAUSE, edition: secondEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck(
      createWalkerFile({
        file: filePath.value,
        source: '{ "extends": "./tsconfig.base.json", "compilerOptions": { "strict": false } }',
      }),
    );

    expect(preparedFile).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [
          { check: STRICT, anchor: FILE_ANCHOR, snippet: "compilerOptions.strict = false" },
          {
            check: CATCH,
            anchor: FILE_ANCHOR,
            snippet:
              "compilerOptions.useUnknownInCatchVariables = false, turned off in tsconfig.json",
          },
        ],
      },
    });
  });

  it("reports each option a tsconfig.json leaves out as unknown when its configuration cannot be resolved", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const resolve = vi
      .fn<CompilerOptionsResolution["resolve"]>()
      .mockReturnValue({ kind: "unresolved", detail: "TS5083 Cannot read file 'missing.json'." });
    const resolutionOf = vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
      resolve,
      readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
    });
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: JSONC,
      resolutionOf,
    }).createPreparedCheck({
      bindings: [
        { ...STRICT_CLAUSE, edition: secondEdition.value },
        { ...UNCHECKED_CLAUSE, edition: secondEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck(
      createWalkerFile({
        file: filePath.value,
        source: '{ "extends": "./missing.json", "compilerOptions": { "strict": true } }',
      }),
    );

    expect(preparedFile).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [
          { check: STRICT, anchor: FILE_ANCHOR, snippet: "compilerOptions.strict = true" },
          {
            check: UNCHECKED,
            anchor: FILE_ANCHOR,
            snippet:
              "compilerOptions.noUncheckedIndexedAccess unknown: TS5083 Cannot read file 'missing.json'.",
          },
        ],
      },
    });
  });

  it("judges only the bindings selected under edition 2 when the editions differ", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const resolve = vi
      .fn<CompilerOptionsResolution["resolve"]>()
      .mockReturnValue({ kind: "resolved", effective: ALL_OFF, bases: [] });
    const resolutionOf = vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
      resolve,
      readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
    });
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: JSONC,
      resolutionOf,
    }).createPreparedCheck({
      bindings: [
        { ...STRICT_CLAUSE, edition: firstEdition.value },
        { ...UNCHECKED_CLAUSE, edition: secondEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck(
      createWalkerFile({ file: filePath.value, source: '{ "compilerOptions": {} }' }),
    );

    expect(preparedFile).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [
          {
            check: UNCHECKED,
            anchor: FILE_ANCHOR,
            snippet:
              "compilerOptions.noUncheckedIndexedAccess unset, and this file extends no base",
          },
        ],
      },
    });
  });
});

describe("CD3 edition 2 over a tsconfig.json that compiles no files", () => {
  it("leaves the options of a solution-style tsconfig.json unjudged, since they apply to no file", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const resolve = vi
      .fn<CompilerOptionsResolution["resolve"]>()
      .mockReturnValue({ kind: "compiles-nothing" });
    const resolutionOf = vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
      resolve,
      readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
    });
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: JSONC,
      resolutionOf,
    }).createPreparedCheck({
      bindings: [
        { ...STRICT_CLAUSE, edition: secondEdition.value },
        { ...UNCHECKED_CLAUSE, edition: secondEdition.value },
        { ...EXACT_CLAUSE, edition: secondEdition.value },
        { ...OVERRIDE_CLAUSE, edition: secondEdition.value },
        { ...FALLTHROUGH_CLAUSE, edition: secondEdition.value },
        { ...PROPERTY_CLAUSE, edition: secondEdition.value },
        { ...CATCH_CLAUSE, edition: secondEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck(
      createWalkerFile({
        file: filePath.value,
        source: '{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }',
      }),
    );

    expect(preparedFile).toEqual({
      outcome: "ok",
      value: { kind: "complete", hits: [] },
    });
  });

  it("still flags an option such a tsconfig.json sets itself, as edition 1 does", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const resolve = vi
      .fn<CompilerOptionsResolution["resolve"]>()
      .mockReturnValue({ kind: "compiles-nothing" });
    const resolutionOf = vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
      resolve,
      readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
    });
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: JSONC,
      resolutionOf,
    }).createPreparedCheck({
      bindings: [
        { ...STRICT_CLAUSE, edition: secondEdition.value },
        { ...UNCHECKED_CLAUSE, edition: secondEdition.value },
        { ...EXACT_CLAUSE, edition: secondEdition.value },
        { ...OVERRIDE_CLAUSE, edition: secondEdition.value },
        { ...FALLTHROUGH_CLAUSE, edition: secondEdition.value },
        { ...PROPERTY_CLAUSE, edition: secondEdition.value },
        { ...CATCH_CLAUSE, edition: secondEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck(
      createWalkerFile({
        file: filePath.value,
        source: '{ "files": [], "compilerOptions": { "strict": false } }',
      }),
    );

    expect(preparedFile).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [{ check: STRICT, anchor: FILE_ANCHOR, snippet: "compilerOptions.strict = false" }],
      },
    });
  });
});

describe("CD3 edition 3 judging the configs a tsconfig.json references", () => {
  it("finds a weakened option in a referenced config, naming the root that reached it", () => {
    const paths = everyOk({
      entries: ["tsconfig.app.json", "tsconfig.json"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [tsconfigApp, tsconfigPath] = paths.value;
    const thirdEdition = createEdition("3");
    assert(thirdEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;
    const readReferences = vi
      .fn<CompilerOptionsResolution["readReferences"]>()
      .mockReturnValueOnce([{ kind: "repository", file: tsconfigApp }])
      .mockReturnValueOnce([]);
    const resolve = vi.fn<CompilerOptionsResolution["resolve"]>();
    const prepared = createCompilerOverridesCheck({
      jsonc: createDefaultJsoncParsePort({ trailingCommas: "refused" }),
      resolutionOf: vi
        .fn<CompilerOptionsResolutionOf>()
        .mockReturnValue({ resolve, readReferences }),
    }).createPreparedCheck({
      bindings: [{ ...STRICT_CLAUSE, edition: thirdEdition.value }],
      repository: {
        files: [tsconfigPath, tsconfigApp],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const judged = prepared.value.createFileCheck({
      file: tsconfigApp,
      readText: () => ({ outcome: "ok", value: '{ "compilerOptions": { "strict": false } }' }),
    });

    expect(judged).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [
          {
            check: STRICT,
            anchor: FILE_ANCHOR,
            snippet: "compilerOptions.strict = false, referenced from tsconfig.json",
          },
        ],
      },
    });
    expect(readReferences.mock.calls).toEqual([
      [{ file: "tsconfig.json" }],
      [{ file: "tsconfig.app.json" }],
    ]);
  });

  it("passes a referenced config whose base turns every option on", () => {
    const paths = everyOk({
      entries: ["tsconfig.app.json", "tsconfig.json"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [tsconfigApp, tsconfigPath] = paths.value;
    const thirdEdition = createEdition("3");
    assert(thirdEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;
    const prepared = createCompilerOverridesCheck({
      jsonc: createDefaultJsoncParsePort({ trailingCommas: "refused" }),
      resolutionOf: vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
        resolve: vi
          .fn<CompilerOptionsResolution["resolve"]>()
          .mockReturnValue({ kind: "resolved", effective: ALL_ON, bases: [] }),
        readReferences: vi
          .fn<CompilerOptionsResolution["readReferences"]>()
          .mockReturnValueOnce([{ kind: "repository", file: tsconfigApp }])
          .mockReturnValueOnce([]),
      }),
    }).createPreparedCheck({
      bindings: [{ ...STRICT_CLAUSE, edition: thirdEdition.value }],
      repository: {
        files: [tsconfigPath, tsconfigApp],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const judged = prepared.value.createFileCheck({
      file: tsconfigApp,
      readText: () => ({ outcome: "ok", value: '{ "extends": "./tsconfig.base.json" }' }),
    });

    expect(judged).toEqual({ outcome: "ok", value: { kind: "complete", hits: [] } });
  });

  it("flags each selected option as unknown on a config whose reference is missing", () => {
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const thirdEdition = createEdition("3");
    assert(thirdEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;
    const prepared = createCompilerOverridesCheck({
      jsonc: createDefaultJsoncParsePort({ trailingCommas: "refused" }),
      resolutionOf: vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
        resolve: vi
          .fn<CompilerOptionsResolution["resolve"]>()
          .mockReturnValue({ kind: "compiles-nothing" }),
        readReferences: vi
          .fn<CompilerOptionsResolution["readReferences"]>()
          .mockReturnValueOnce([{ kind: "missing", path: "tsconfig.node.json" }]),
      }),
    }).createPreparedCheck({
      bindings: [
        { ...STRICT_CLAUSE, edition: thirdEdition.value },
        { ...UNCHECKED_CLAUSE, edition: thirdEdition.value },
      ],
      repository: {
        files: [tsconfigPath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const root = prepared.value.createFileCheck({
      file: tsconfigPath.value,
      readText: () => ({ outcome: "ok", value: '{ "files": [] }' }),
    });

    expect(root).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [
          {
            check: STRICT,
            anchor: FILE_ANCHOR,
            snippet: "compilerOptions.strict unknown: reference tsconfig.node.json is missing",
          },
          {
            check: UNCHECKED,
            anchor: FILE_ANCHOR,
            snippet:
              "compilerOptions.noUncheckedIndexedAccess unknown: reference tsconfig.node.json is missing",
          },
        ],
      },
    });
  });

  it("flags a selected option as unknown on the config whose reference closes a cycle", () => {
    const paths = everyOk({
      entries: ["tsconfig.app.json", "tsconfig.json"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [tsconfigApp, tsconfigPath] = paths.value;
    const thirdEdition = createEdition("3");
    assert(thirdEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;
    const prepared = createCompilerOverridesCheck({
      jsonc: createDefaultJsoncParsePort({ trailingCommas: "refused" }),
      resolutionOf: vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
        resolve: vi
          .fn<CompilerOptionsResolution["resolve"]>()
          .mockReturnValue({ kind: "compiles-nothing" }),
        readReferences: vi
          .fn<CompilerOptionsResolution["readReferences"]>()
          .mockReturnValueOnce([{ kind: "repository", file: tsconfigApp }])
          .mockReturnValueOnce([{ kind: "repository", file: tsconfigPath }]),
      }),
    }).createPreparedCheck({
      bindings: [{ ...STRICT_CLAUSE, edition: thirdEdition.value }],
      repository: {
        files: [tsconfigPath, tsconfigApp],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const root = prepared.value.createFileCheck({
      file: tsconfigPath,
      readText: () => ({ outcome: "ok", value: '{ "files": [] }' }),
    });
    const referenced = prepared.value.createFileCheck({
      file: tsconfigApp,
      readText: () => ({ outcome: "ok", value: '{ "files": [] }' }),
    });

    expect({ root, referenced }).toEqual({
      root: { outcome: "ok", value: { kind: "complete", hits: [] } },
      referenced: {
        outcome: "ok",
        value: {
          kind: "complete",
          hits: [
            {
              check: STRICT,
              anchor: FILE_ANCHOR,
              snippet:
                "compilerOptions.strict unknown: reference tsconfig.json forms a cycle: tsconfig.json, tsconfig.app.json, tsconfig.json",
            },
          ],
        },
      },
    });
  });

  it("skips a referenced config outside the checked set, without judging it or following it", () => {
    const paths = everyOk({
      entries: ["excluded/tsconfig.app.json", "tsconfig.json"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [excludedTsconfigApp, tsconfigPath] = paths.value;
    const thirdEdition = createEdition("3");
    assert(thirdEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;
    const readReferences = vi
      .fn<CompilerOptionsResolution["readReferences"]>()
      .mockReturnValueOnce([{ kind: "repository", file: excludedTsconfigApp }]);
    const prepared = createCompilerOverridesCheck({
      jsonc: createDefaultJsoncParsePort({ trailingCommas: "refused" }),
      resolutionOf: vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
        resolve: vi
          .fn<CompilerOptionsResolution["resolve"]>()
          .mockReturnValue({ kind: "compiles-nothing" }),
        readReferences,
      }),
    }).createPreparedCheck({
      bindings: [{ ...STRICT_CLAUSE, edition: thirdEdition.value }],
      repository: {
        files: [tsconfigPath],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const root = prepared.value.createFileCheck({
      file: tsconfigPath,
      readText: () => ({ outcome: "ok", value: '{ "files": [] }' }),
    });

    const excluded = prepared.value.createFileCheck({
      file: excludedTsconfigApp,
      readText: () => ({ outcome: "ok", value: '{ "compilerOptions": { "strict": false } }' }),
    });

    expect({ root, excluded }).toEqual({
      root: { outcome: "ok", value: { kind: "complete", hits: [] } },
      excluded: { outcome: "ok", value: { kind: "skipped" } },
    });
    expect(readReferences.mock.calls).toEqual([[{ file: "tsconfig.json" }]]);
  });

  it("reads no references and leaves a referenced config unjudged under edition 2", () => {
    const paths = everyOk({
      entries: ["tsconfig.json", "tsconfig.app.json"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [tsconfigPath, tsconfigApp] = paths.value;
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;
    const readReferences = vi.fn<CompilerOptionsResolution["readReferences"]>();
    const prepared = createCompilerOverridesCheck({
      jsonc: createDefaultJsoncParsePort({ trailingCommas: "refused" }),
      resolutionOf: vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
        resolve: vi.fn<CompilerOptionsResolution["resolve"]>(),
        readReferences,
      }),
    }).createPreparedCheck({
      bindings: [{ ...STRICT_CLAUSE, edition: secondEdition.value }],
      repository: {
        files: [tsconfigPath, tsconfigApp],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const referenced = prepared.value.createFileCheck({
      file: tsconfigApp,
      readText: () => ({ outcome: "ok", value: '{ "compilerOptions": { "strict": false } }' }),
    });

    expect(referenced).toEqual({ outcome: "ok", value: { kind: "skipped" } });
    expect(readReferences).not.toHaveBeenCalled();
  });
});
