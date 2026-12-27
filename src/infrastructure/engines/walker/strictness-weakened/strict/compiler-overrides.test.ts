import { assert, describe, expect, it, vi } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { ConfigDiagnostic } from "../../../../../domain/runner/runner-result-types.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import type { JsoncParsePort } from "../../../../kernel/jsonc-parse.ts";
import { createDefaultJsoncParsePort } from "../../../../kernel/jsonc-parse.ts";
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
const STRICT_BINDING = {
  address: STRICT,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/infrastructure/engines/walker/strictness-weakened/strict",
  settingValues: {},
  settings: { module: "compiler-overrides.ts" },
} satisfies Omit<CheckBinding, "edition">;
const UNCHECKED_BINDING = {
  address: UNCHECKED,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/infrastructure/engines/walker/strictness-weakened/strict",
  settingValues: {},
  settings: { module: "compiler-overrides.ts" },
} satisfies Omit<CheckBinding, "edition">;
const EXACT_BINDING = {
  address: EXACT,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/infrastructure/engines/walker/strictness-weakened/strict",
  settingValues: {},
  settings: { module: "compiler-overrides.ts" },
} satisfies Omit<CheckBinding, "edition">;
const OVERRIDE_BINDING = {
  address: OVERRIDE,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/infrastructure/engines/walker/strictness-weakened/strict",
  settingValues: {},
  settings: { module: "compiler-overrides.ts" },
} satisfies Omit<CheckBinding, "edition">;
const FALLTHROUGH_BINDING = {
  address: FALLTHROUGH,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/infrastructure/engines/walker/strictness-weakened/strict",
  settingValues: {},
  settings: { module: "compiler-overrides.ts" },
} satisfies Omit<CheckBinding, "edition">;
const PROPERTY_BINDING = {
  address: PROPERTY,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/infrastructure/engines/walker/strictness-weakened/strict",
  settingValues: {},
  settings: { module: "compiler-overrides.ts" },
} satisfies Omit<CheckBinding, "edition">;
const CATCH_BINDING = {
  address: CATCH,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/infrastructure/engines/walker/strictness-weakened/strict",
  settingValues: {},
  settings: { module: "compiler-overrides.ts" },
} satisfies Omit<CheckBinding, "edition">;

describe("the syntax API these cases run over", () => {
  it("is the current TypeScript line from the development install", () => {
    assert(loadedParsePort.outcome === "ok");

    expect(loadedParsePort.value.syntaxApi.version).toMatch(/^6\./);
  });
});

describe("strict over existing explicit compiler overrides", () => {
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
        { ...CATCH_BINDING, edition: firstEdition.value },
        { ...UNCHECKED_BINDING, edition: firstEdition.value },
        { ...STRICT_BINDING, edition: firstEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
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
        { ...STRICT_BINDING, edition: firstEdition.value },
        { ...UNCHECKED_BINDING, edition: firstEdition.value },
        { ...EXACT_BINDING, edition: firstEdition.value },
        { ...OVERRIDE_BINDING, edition: firstEdition.value },
        { ...FALLTHROUGH_BINDING, edition: firstEdition.value },
        { ...PROPERTY_BINDING, edition: firstEdition.value },
        { ...CATCH_BINDING, edition: firstEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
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
        { ...STRICT_BINDING, edition: firstEdition.value },
        { ...UNCHECKED_BINDING, edition: firstEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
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
          { ...STRICT_BINDING, edition: firstEdition.value },
          { ...UNCHECKED_BINDING, edition: firstEdition.value },
          { ...EXACT_BINDING, edition: firstEdition.value },
          { ...OVERRIDE_BINDING, edition: firstEdition.value },
          { ...FALLTHROUGH_BINDING, edition: firstEdition.value },
          { ...PROPERTY_BINDING, edition: firstEdition.value },
          { ...CATCH_BINDING, edition: firstEdition.value },
        ],
        repository: {
          files: [filePath.value],
          readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
          disk: EMPTY_DISK,
          testFiles: DEFAULT_TEST_FILES,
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
        { ...STRICT_BINDING, edition: firstEdition.value },
        { ...UNCHECKED_BINDING, edition: firstEdition.value },
        { ...EXACT_BINDING, edition: firstEdition.value },
        { ...OVERRIDE_BINDING, edition: firstEdition.value },
        { ...FALLTHROUGH_BINDING, edition: firstEdition.value },
        { ...PROPERTY_BINDING, edition: firstEdition.value },
        { ...CATCH_BINDING, edition: firstEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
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
        { ...STRICT_BINDING, edition: firstEdition.value },
        { ...UNCHECKED_BINDING, edition: firstEdition.value },
        { ...EXACT_BINDING, edition: firstEdition.value },
        { ...OVERRIDE_BINDING, edition: firstEdition.value },
        { ...FALLTHROUGH_BINDING, edition: firstEdition.value },
        { ...PROPERTY_BINDING, edition: firstEdition.value },
        { ...CATCH_BINDING, edition: firstEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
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
        { ...STRICT_BINDING, edition: firstEdition.value },
        { ...UNCHECKED_BINDING, edition: firstEdition.value },
        { ...EXACT_BINDING, edition: firstEdition.value },
        { ...OVERRIDE_BINDING, edition: firstEdition.value },
        { ...FALLTHROUGH_BINDING, edition: firstEdition.value },
        { ...PROPERTY_BINDING, edition: firstEdition.value },
        { ...CATCH_BINDING, edition: firstEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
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
        { ...STRICT_BINDING, edition: firstEdition.value },
        { ...UNCHECKED_BINDING, edition: firstEdition.value },
        { ...EXACT_BINDING, edition: firstEdition.value },
        { ...OVERRIDE_BINDING, edition: firstEdition.value },
        { ...FALLTHROUGH_BINDING, edition: firstEdition.value },
        { ...PROPERTY_BINDING, edition: firstEdition.value },
        { ...CATCH_BINDING, edition: firstEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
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
        { ...STRICT_BINDING, edition: firstEdition.value },
        { ...UNCHECKED_BINDING, edition: firstEdition.value },
        { ...EXACT_BINDING, edition: firstEdition.value },
        { ...OVERRIDE_BINDING, edition: firstEdition.value },
        { ...FALLTHROUGH_BINDING, edition: firstEdition.value },
        { ...PROPERTY_BINDING, edition: firstEdition.value },
        { ...CATCH_BINDING, edition: firstEdition.value },
      ],
      repository: {
        files: [file],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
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
        { ...STRICT_BINDING, edition: firstEdition.value },
        { ...UNCHECKED_BINDING, edition: firstEdition.value },
        { ...EXACT_BINDING, edition: firstEdition.value },
        { ...OVERRIDE_BINDING, edition: firstEdition.value },
        { ...FALLTHROUGH_BINDING, edition: firstEdition.value },
        { ...PROPERTY_BINDING, edition: firstEdition.value },
        { ...CATCH_BINDING, edition: firstEdition.value },
      ],
      repository: {
        files: [file],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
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

describe("strict in either edition", () => {
  it.each([
    {
      edition: "1",
      hits: [
        { check: STRICT, anchor: FILE_ANCHOR, snippet: "compilerOptions.strict = true" },
        {
          check: UNCHECKED,
          anchor: FILE_ANCHOR,
          snippet: "compilerOptions.noUncheckedIndexedAccess = false",
        },
        {
          check: EXACT,
          anchor: FILE_ANCHOR,
          snippet: "compilerOptions.exactOptionalPropertyTypes = true",
        },
        {
          check: OVERRIDE,
          anchor: FILE_ANCHOR,
          snippet: "compilerOptions.noImplicitOverride = true",
        },
        {
          check: FALLTHROUGH,
          anchor: FILE_ANCHOR,
          snippet: "compilerOptions.noFallthroughCasesInSwitch = true",
        },
        {
          check: PROPERTY,
          anchor: FILE_ANCHOR,
          snippet: "compilerOptions.noPropertyAccessFromIndexSignature = true",
        },
        {
          check: CATCH,
          anchor: FILE_ANCHOR,
          snippet: "compilerOptions.useUnknownInCatchVariables = true",
        },
      ],
    },
    {
      edition: "2",
      hits: [
        { check: STRICT, anchor: FILE_ANCHOR, snippet: "compilerOptions.strict = true" },
        {
          check: UNCHECKED,
          anchor: FILE_ANCHOR,
          snippet: "compilerOptions.noUncheckedIndexedAccess = false",
        },
        {
          check: EXACT,
          anchor: FILE_ANCHOR,
          snippet: "compilerOptions.exactOptionalPropertyTypes = true",
        },
        {
          check: OVERRIDE,
          anchor: FILE_ANCHOR,
          snippet: "compilerOptions.noImplicitOverride = true",
        },
        {
          check: FALLTHROUGH,
          anchor: FILE_ANCHOR,
          snippet: "compilerOptions.noFallthroughCasesInSwitch = true",
        },
        {
          check: PROPERTY,
          anchor: FILE_ANCHOR,
          snippet: "compilerOptions.noPropertyAccessFromIndexSignature = true",
        },
        {
          check: CATCH,
          anchor: FILE_ANCHOR,
          snippet: "compilerOptions.useUnknownInCatchVariables = true",
        },
      ],
    },
  ] as const)(
    "flags each selected option a tsconfig.json sets itself, in order, and resolves nothing under edition $edition",
    ({ edition, hits }) => {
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
          { ...STRICT_BINDING, edition: rowEdition.value },
          { ...UNCHECKED_BINDING, edition: rowEdition.value },
          { ...EXACT_BINDING, edition: rowEdition.value },
          { ...OVERRIDE_BINDING, edition: rowEdition.value },
          { ...FALLTHROUGH_BINDING, edition: rowEdition.value },
          { ...PROPERTY_BINDING, edition: rowEdition.value },
          { ...CATCH_BINDING, edition: rowEdition.value },
        ],
        repository: {
          files: [filePath.value],
          readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
          disk: EMPTY_DISK,
          testFiles: DEFAULT_TEST_FILES,
          readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        },
        syntaxApi: loadedParsePort.value.syntaxApi,
      });
      assert(prepared.outcome === "ok");

      const preparedFile = prepared.value.createFileCheck(
        createWalkerFile({ file: filePath.value, source: everyOptionSource }),
      );

      expect(preparedFile).toEqual({ outcome: "ok", value: { kind: "complete", hits } });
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
          { ...STRICT_BINDING, edition: rowEdition.value },
          { ...UNCHECKED_BINDING, edition: rowEdition.value },
          { ...EXACT_BINDING, edition: rowEdition.value },
          { ...OVERRIDE_BINDING, edition: rowEdition.value },
          { ...FALLTHROUGH_BINDING, edition: rowEdition.value },
          { ...PROPERTY_BINDING, edition: rowEdition.value },
          { ...CATCH_BINDING, edition: rowEdition.value },
        ],
        repository: {
          files: [file.value],
          readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
          disk: EMPTY_DISK,
          testFiles: DEFAULT_TEST_FILES,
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

describe("strict edition 1", () => {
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
        { ...STRICT_BINDING, edition: firstEdition.value },
        { ...UNCHECKED_BINDING, edition: firstEdition.value },
        { ...EXACT_BINDING, edition: firstEdition.value },
        { ...OVERRIDE_BINDING, edition: firstEdition.value },
        { ...FALLTHROUGH_BINDING, edition: firstEdition.value },
        { ...PROPERTY_BINDING, edition: firstEdition.value },
        { ...CATCH_BINDING, edition: firstEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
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

describe("strict edition 2 judging the options a tsconfig.json resolves to", () => {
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
        { ...STRICT_BINDING, edition: secondEdition.value },
        { ...UNCHECKED_BINDING, edition: secondEdition.value },
        { ...EXACT_BINDING, edition: secondEdition.value },
        { ...OVERRIDE_BINDING, edition: secondEdition.value },
        { ...FALLTHROUGH_BINDING, edition: secondEdition.value },
        { ...PROPERTY_BINDING, edition: secondEdition.value },
        { ...CATCH_BINDING, edition: secondEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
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
        { ...STRICT_BINDING, edition: secondEdition.value },
        { ...UNCHECKED_BINDING, edition: secondEdition.value },
        { ...EXACT_BINDING, edition: secondEdition.value },
        { ...OVERRIDE_BINDING, edition: secondEdition.value },
        { ...FALLTHROUGH_BINDING, edition: secondEdition.value },
        { ...PROPERTY_BINDING, edition: secondEdition.value },
        { ...CATCH_BINDING, edition: secondEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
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
      bindings: [{ ...UNCHECKED_BINDING, edition: secondEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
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
      bindings: [{ ...EXACT_BINDING, edition: secondEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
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

describe("strict edition 2 naming where an option is left unset or turned off", () => {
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
      bindings: [{ ...OVERRIDE_BINDING, edition: secondEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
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
      bindings: [{ ...CATCH_BINDING, edition: secondEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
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
        { ...STRICT_BINDING, edition: secondEdition.value },
        { ...CATCH_BINDING, edition: secondEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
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

  it("reports an option a tsconfig.json leaves out as an unresolved reference, with TypeScript's diagnostic as its reason, when its configuration cannot be resolved", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const diagnostic: ConfigDiagnostic = {
      code: 5083,
      message: { kind: "parser-text", parser: "typescript", text: "Cannot read file 'a.json'." },
    };
    const resolutionOf = vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
      resolve: vi
        .fn<CompilerOptionsResolution["resolve"]>()
        .mockReturnValue({ kind: "unresolved", diagnostics: [diagnostic] }),
      readReferences: vi.fn<CompilerOptionsResolution["readReferences"]>().mockReturnValue([]),
    });
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: JSONC,
      resolutionOf,
    }).createPreparedCheck({
      bindings: [{ ...UNCHECKED_BINDING, edition: secondEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const preparedFile = prepared.value.createFileCheck(
      createWalkerFile({
        file: filePath.value,
        source: '{ "extends": "./a.json" }',
      }),
    );

    expect(preparedFile).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [
          {
            check: UNCHECKED,
            anchor: FILE_ANCHOR,
            snippet: "compilerOptions.noUncheckedIndexedAccess",
            remedy: {
              unresolved: { kind: "config-diagnostic", diagnostics: [diagnostic] },
            },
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
        { ...STRICT_BINDING, edition: firstEdition.value },
        { ...UNCHECKED_BINDING, edition: secondEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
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

describe("strict edition 2 over a tsconfig.json that compiles no files", () => {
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
        { ...STRICT_BINDING, edition: secondEdition.value },
        { ...UNCHECKED_BINDING, edition: secondEdition.value },
        { ...EXACT_BINDING, edition: secondEdition.value },
        { ...OVERRIDE_BINDING, edition: secondEdition.value },
        { ...FALLTHROUGH_BINDING, edition: secondEdition.value },
        { ...PROPERTY_BINDING, edition: secondEdition.value },
        { ...CATCH_BINDING, edition: secondEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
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
        { ...STRICT_BINDING, edition: secondEdition.value },
        { ...UNCHECKED_BINDING, edition: secondEdition.value },
        { ...EXACT_BINDING, edition: secondEdition.value },
        { ...OVERRIDE_BINDING, edition: secondEdition.value },
        { ...FALLTHROUGH_BINDING, edition: secondEdition.value },
        { ...PROPERTY_BINDING, edition: secondEdition.value },
        { ...CATCH_BINDING, edition: secondEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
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

describe("strict edition 3 judging the configs a tsconfig.json references", () => {
  it("finds a weakened option in a referenced config, naming the root that reached it", () => {
    const tsconfigApp = createRepoPath("tsconfig.app.json");
    assert(tsconfigApp.outcome === "ok");
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const thirdEdition = createEdition("3");
    assert(thirdEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;
    const readReferences = vi
      .fn<CompilerOptionsResolution["readReferences"]>()
      .mockReturnValueOnce([{ kind: "repository", file: tsconfigApp.value }])
      .mockReturnValueOnce([]);
    const resolve = vi.fn<CompilerOptionsResolution["resolve"]>();
    const prepared = createCompilerOverridesCheck({
      jsonc: createDefaultJsoncParsePort({ trailingCommas: "refused" }),
      resolutionOf: vi
        .fn<CompilerOptionsResolutionOf>()
        .mockReturnValue({ resolve, readReferences }),
    }).createPreparedCheck({
      bindings: [{ ...STRICT_BINDING, edition: thirdEdition.value }],
      repository: {
        files: [tsconfigPath.value, tsconfigApp.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const judged = prepared.value.createFileCheck({
      file: tsconfigApp.value,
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
            snippet: "compilerOptions.strict = false",
            specifics: { "referenced-from": "tsconfig.json" },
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
    const tsconfigApp = createRepoPath("tsconfig.app.json");
    assert(tsconfigApp.outcome === "ok");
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
          .mockReturnValue({ kind: "resolved", effective: ALL_ON, bases: [] }),
        readReferences: vi
          .fn<CompilerOptionsResolution["readReferences"]>()
          .mockReturnValueOnce([{ kind: "repository", file: tsconfigApp.value }])
          .mockReturnValueOnce([]),
      }),
    }).createPreparedCheck({
      bindings: [{ ...STRICT_BINDING, edition: thirdEdition.value }],
      repository: {
        files: [tsconfigPath.value, tsconfigApp.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const judged = prepared.value.createFileCheck({
      file: tsconfigApp.value,
      readText: () => ({ outcome: "ok", value: '{ "extends": "./tsconfig.base.json" }' }),
    });

    expect(judged).toEqual({ outcome: "ok", value: { kind: "complete", hits: [] } });
  });

  it("flags each selected option as an unresolved reference on a config whose reference is missing, naming the reference", () => {
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const thirdEdition = createEdition("3");
    assert(thirdEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: JSONC,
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
        { ...STRICT_BINDING, edition: thirdEdition.value },
        { ...UNCHECKED_BINDING, edition: thirdEdition.value },
      ],
      repository: {
        files: [tsconfigPath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const remedy = {
      unresolved: { kind: "reference-missing", reference: "tsconfig.node.json" },
    } as const;

    const root = prepared.value.createFileCheck({
      file: tsconfigPath.value,
      readText: () => ({ outcome: "ok", value: '{ "files": [] }' }),
    });

    expect(root).toEqual({
      outcome: "ok",
      value: {
        kind: "complete",
        hits: [
          { check: STRICT, anchor: FILE_ANCHOR, snippet: "compilerOptions.strict", remedy },
          {
            check: UNCHECKED,
            anchor: FILE_ANCHOR,
            snippet: "compilerOptions.noUncheckedIndexedAccess",
            remedy,
          },
        ],
      },
    });
  });

  it("flags a selected option as an unresolved reference on the config whose reference closes a cycle, naming the chain", () => {
    const tsconfigApp = createRepoPath("tsconfig.app.json");
    assert(tsconfigApp.outcome === "ok");
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const thirdEdition = createEdition("3");
    assert(thirdEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const prepared = createCompilerOverridesCheck({
      jsonc: JSONC,
      resolutionOf: vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
        resolve: vi
          .fn<CompilerOptionsResolution["resolve"]>()
          .mockReturnValue({ kind: "compiles-nothing" }),
        readReferences: vi
          .fn<CompilerOptionsResolution["readReferences"]>()
          .mockReturnValueOnce([{ kind: "repository", file: tsconfigApp.value }])
          .mockReturnValueOnce([{ kind: "repository", file: tsconfigPath.value }]),
      }),
    }).createPreparedCheck({
      bindings: [{ ...STRICT_BINDING, edition: thirdEdition.value }],
      repository: {
        files: [tsconfigPath.value, tsconfigApp.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const cycleHit = {
      check: STRICT,
      anchor: FILE_ANCHOR,
      snippet: "compilerOptions.strict",
      remedy: {
        unresolved: {
          kind: "reference-cycle",
          chain: [tsconfigPath.value, tsconfigApp.value, tsconfigPath.value],
        },
      },
    };

    const root = prepared.value.createFileCheck({
      file: tsconfigPath.value,
      readText: () => ({ outcome: "ok", value: '{ "files": [] }' }),
    });
    const referenced = prepared.value.createFileCheck({
      file: tsconfigApp.value,
      readText: () => ({ outcome: "ok", value: '{ "files": [] }' }),
    });

    expect({ root, referenced }).toEqual({
      root: { outcome: "ok", value: { kind: "complete", hits: [] } },
      referenced: { outcome: "ok", value: { kind: "complete", hits: [cycleHit] } },
    });
  });

  it("skips a referenced config outside the checked set, without judging it or following it", () => {
    const excludedTsconfigApp = createRepoPath("excluded/tsconfig.app.json");
    assert(excludedTsconfigApp.outcome === "ok");
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const thirdEdition = createEdition("3");
    assert(thirdEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const { syntaxApi } = loadedParsePort.value;
    const readReferences = vi
      .fn<CompilerOptionsResolution["readReferences"]>()
      .mockReturnValueOnce([{ kind: "repository", file: excludedTsconfigApp.value }]);
    const prepared = createCompilerOverridesCheck({
      jsonc: createDefaultJsoncParsePort({ trailingCommas: "refused" }),
      resolutionOf: vi.fn<CompilerOptionsResolutionOf>().mockReturnValue({
        resolve: vi
          .fn<CompilerOptionsResolution["resolve"]>()
          .mockReturnValue({ kind: "compiles-nothing" }),
        readReferences,
      }),
    }).createPreparedCheck({
      bindings: [{ ...STRICT_BINDING, edition: thirdEdition.value }],
      repository: {
        files: [tsconfigPath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const root = prepared.value.createFileCheck({
      file: tsconfigPath.value,
      readText: () => ({ outcome: "ok", value: '{ "files": [] }' }),
    });

    const excluded = prepared.value.createFileCheck({
      file: excludedTsconfigApp.value,
      readText: () => ({ outcome: "ok", value: '{ "compilerOptions": { "strict": false } }' }),
    });

    expect({ root, excluded }).toEqual({
      root: { outcome: "ok", value: { kind: "complete", hits: [] } },
      excluded: { outcome: "ok", value: { kind: "skipped" } },
    });
    expect(readReferences.mock.calls).toEqual([[{ file: "tsconfig.json" }]]);
  });

  it("reads no references and leaves a referenced config unjudged under edition 2", () => {
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const tsconfigApp = createRepoPath("tsconfig.app.json");
    assert(tsconfigApp.outcome === "ok");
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
      bindings: [{ ...STRICT_BINDING, edition: secondEdition.value }],
      repository: {
        files: [tsconfigPath.value, tsconfigApp.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const referenced = prepared.value.createFileCheck({
      file: tsconfigApp.value,
      readText: () => ({ outcome: "ok", value: '{ "compilerOptions": { "strict": false } }' }),
    });

    expect(referenced).toEqual({ outcome: "ok", value: { kind: "skipped" } });
    expect(readReferences).not.toHaveBeenCalled();
  });
});
