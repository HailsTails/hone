import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { VENDORED_CHANGES_WITHOUT_BASE } from "../../../../../domain/repository/vendored-changes.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import { createWalkerRunner } from "../../runner/create-walker-runner.ts";
import { walkerPieceSettingsSchema } from "../../runner/pieces/walker-check-schema.ts";
import type { TypeScriptParsePort } from "../../runner/toolchain/typescript-parse.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./cast-expressions.ts";
import piece from "./piece.json" with { type: "json" };

const loadedParsePort = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});
const EXPECTATION = "@ts-expect-" + "error";
const IGNORE = "@ts-" + "ignore";
const NOCHECK = "@ts-" + "nocheck";
const ADDRESS: CheckAddressText = "claimed-type#unlisted-cast-site";
const TEST_FILE = "src/basket.test.ts";
const GENERATED_FILE = "dist/basket.ts";
const SETTINGS = walkerPieceSettingsSchema.parse(piece.settings);

const BINDING = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/infrastructure/engines/walker/claimed-type/unlisted-cast-site",
  settingValues: {},
  settings: SETTINGS,
} satisfies Omit<CheckBinding, "edition">;

const modules: ModuleLoaderPort = {
  load: vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({ outcome: "ok", value: { check } }),
};

const runCastFreeRepository = (request: {
  readonly source: string;
  readonly parse: TypeScriptParsePort;
  readonly binding: CheckBinding;
  readonly testFile: RepoPath;
  readonly generatedFile: RepoPath;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
}) =>
  createWalkerRunner({
    fileText: {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: request.source }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn<FileTextPort["write"]>(),
    },
    modules,
    path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
    parse: request.parse,
    entryKind: { kindOf: () => "absent" },
  }).run({
    repoRoot: request.repoRoot,
    installRoot: request.installRoot,
    files: [request.testFile, request.generatedFile],
    trackedPaths: [request.testFile, request.generatedFile],
    uncheckedPaths: [],
    bindings: [request.binding],
    answered: [],
    declaredConfigRoots: [],
    declaredConfigLookup: undefined,
    testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
    layers: [],
    generated: [],
    fixtures: [],
    readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    readVendoredChanges: () => VENDORED_CHANGES_WITHOUT_BASE,
  });

const createInlineDisable = (request: {
  readonly line: number;
  readonly text: string;
  readonly extent: "lines" | "to-end-of-file";
}) => ({
  kind: "inline-disable",
  check: ADDRESS,
  file: TEST_FILE,
  ...request,
  reach: "one-check",
});

describe("unlisted cast site piece.json", () => {
  it("declares every type directive the compiler honours as an escape of cast-expressions", () => {
    expect(SETTINGS).toEqual({
      module: "cast-expressions.ts",
      escapingDirectives: [EXPECTATION, IGNORE, NOCHECK],
    });
  });

  it.each([
    {
      directive: "a nocheck, reaching to the end of the file",
      source: `// ${NOCHECK}\nexport const first: string = 1;\n`,
      nativeExceptions: [
        createInlineDisable({ line: 1, text: `// ${NOCHECK}`, extent: "to-end-of-file" }),
      ],
    },
    {
      directive: "an expect-error with a tracked reference, reaching its lines",
      source: `export const total = (lines: readonly number[]): number => {\n  // ${EXPECTATION} until lines is typed (#42)\n  return lines.sum();\n};\n`,
      nativeExceptions: [
        createInlineDisable({
          line: 2,
          text: `// ${EXPECTATION} until lines is typed (#42)`,
          extent: "lines",
        }),
      ],
    },
    {
      directive: "an ignore, reaching its lines",
      source: `// ${IGNORE}\nexport const first: string = 1;\n`,
      nativeExceptions: [createInlineDisable({ line: 1, text: `// ${IGNORE}`, extent: "lines" })],
    },
  ])(
    "reports $directive in a cast-free test file as an inline disable of cast-expressions, and none in a generated folder",
    async ({ source, nativeExceptions }) => {
      const repoRoot = createAbsoluteRoot("/repo");
      assert(repoRoot.outcome === "ok");
      const installRoot = createAbsoluteRoot("/install");
      assert(installRoot.outcome === "ok");
      const testFile = createRepoPath(TEST_FILE);
      assert(testFile.outcome === "ok");
      const generatedFile = createRepoPath(GENERATED_FILE);
      assert(generatedFile.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      assert(
        loadedParsePort.outcome === "ok",
        "the typescript line loads from the development install",
      );

      const report = await runCastFreeRepository({
        source: source,
        parse: loadedParsePort.value,
        binding: { ...BINDING, edition: firstEdition.value },
        testFile: testFile.value,
        generatedFile: generatedFile.value,
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
      });

      expect(report).toEqual({
        outcome: "ok",
        value: {
          projection: "none",
          slices: [],
          unprojectedFolders: [],
          misnamedRuleIds: [],
          hits: [],
          nativeExceptions: nativeExceptions,
          measured: [{ check: ADDRESS, file: TEST_FILE }],
          inapplicable: [{ check: ADDRESS, file: GENERATED_FILE }],
        },
      });
    },
  );

  it("reports all three directives in one file, each at its own line, in the order they appear", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const testFile = createRepoPath(TEST_FILE);
    assert(testFile.outcome === "ok");
    const generatedFile = createRepoPath(GENERATED_FILE);
    assert(generatedFile.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(
      loadedParsePort.outcome === "ok",
      "the typescript line loads from the development install",
    );

    const report = await runCastFreeRepository({
      source: `// ${NOCHECK}\nexport const total = (lines: readonly number[]): number => {\n  // ${EXPECTATION} until lines is typed (#42)\n  return lines.sum();\n};\n// ${IGNORE}\nexport const first: string = 1;\n`,
      parse: loadedParsePort.value,
      binding: { ...BINDING, edition: firstEdition.value },
      testFile: testFile.value,
      generatedFile: generatedFile.value,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
    });

    expect(report).toEqual({
      outcome: "ok",
      value: {
        projection: "none",
        slices: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        hits: [],
        nativeExceptions: [
          createInlineDisable({ line: 1, text: `// ${NOCHECK}`, extent: "to-end-of-file" }),
          createInlineDisable({
            line: 3,
            text: `// ${EXPECTATION} until lines is typed (#42)`,
            extent: "lines",
          }),
          createInlineDisable({ line: 6, text: `// ${IGNORE}`, extent: "lines" }),
        ],
        measured: [{ check: ADDRESS, file: TEST_FILE }],
        inapplicable: [{ check: ADDRESS, file: GENERATED_FILE }],
      },
    });
    expect(loadedParsePort.value.syntaxApi.version).toMatch(/^6\./);
  });
});
