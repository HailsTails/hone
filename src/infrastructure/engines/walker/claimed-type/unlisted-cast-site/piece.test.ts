import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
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

const CLAUSE = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-2",
  checkSettings: {},
  settings: SETTINGS,
} satisfies Omit<CheckBinding, "edition">;

const SOURCE = `// ${NOCHECK}\nexport const total = (lines: readonly number[]): number => {\n  // ${EXPECTATION} until lines is typed (#42)\n  return lines.sum();\n};\n// ${IGNORE}\nexport const first: string = 1;\n`;

const fileText: FileTextPort = {
  read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: SOURCE }),
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
  write: vi.fn<FileTextPort["write"]>(),
};

const modules: ModuleLoaderPort = {
  load: vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({ outcome: "ok", value: { check } }),
};

const runCastFreeRepository = (request: {
  readonly parse: TypeScriptParsePort;
  readonly binding: CheckBinding;
  readonly testFile: RepoPath;
  readonly generatedFile: RepoPath;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
}) =>
  createWalkerRunner({
    fileText,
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

describe("CD-2 audit piece.json", () => {
  it("declares every type directive the compiler honours as an escape of cast-expressions", () => {
    expect(SETTINGS).toEqual({
      module: "cast-expressions.ts",
      escapingDirectives: [EXPECTATION, IGNORE, NOCHECK],
    });
  });

  it("reports each directive in a cast-free test file as an inline disable of cast-expressions, tracked reference or not, and none in a generated folder", async () => {
    const roots = everyOk({
      entries: ["/repo", "/install"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const paths = everyOk({
      entries: [TEST_FILE, GENERATED_FILE] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [testFile, generatedFile] = paths.value;

    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(
      loadedParsePort.outcome === "ok",
      "the typescript line loads from the development install",
    );

    const report = await runCastFreeRepository({
      parse: loadedParsePort.value,
      binding: { ...CLAUSE, edition: firstEdition.value },
      testFile,
      generatedFile,
      repoRoot,
      installRoot,
    });

    expect(loadedParsePort.value.syntaxApi.version).toMatch(/^6\./);
    expect(report).toEqual({
      outcome: "ok",
      value: {
        projection: "none",
        slices: [],
        nestedConfigurations: [],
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
  });
});
