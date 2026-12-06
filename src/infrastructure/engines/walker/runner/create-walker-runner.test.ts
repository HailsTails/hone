import { assert, describe, expect, it, vi } from "vitest";

import type { NamedEngineRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import type { EntryKindPort } from "../../../../application/ports/file-system/entry-kind-port.ts";
import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import type { CheckAddressText } from "../../../../domain/language-layer/check-address-text.ts";
import { absoluteRootOf } from "../../../../domain/repository/absolute-root-of.ts";
import { repoPathOf } from "../../../../domain/repository/repo-path-of.ts";
import type { Result } from "../../../../domain/result.ts";
import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
import type { Edition } from "../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import type { PieceFailure } from "../../../../domain/runner/piece-failure-types.ts";
import { createPathPort } from "../../../node/path-port.ts";
import { createWalkerRunner } from "./create-walker-runner.ts";
import { CASE_ROOT } from "./pieces/walker-disk.ts";
import type { PreparedFileCheck, PreparedWalkerCheck, WalkerPiece } from "./pieces/walker-piece.ts";
import { defaultTypeScriptModules } from "./toolchain/typescript-parse.ts";
import {
  createParsePort,
  defaultTypeScriptPeers,
  loadParsePort,
} from "./toolchain/typescript-toolchain.ts";

const { default: syntaxApi } = await defaultTypeScriptModules.typescript();
const defaultParsePort = createParsePort({ syntaxApi });

const PIECE_ROOT = "/install/mechanisms/audit/XX-1";
const ALPHA = repoPathOf("src/alpha.ts");
const CONFIG = repoPathOf("tsconfig.json");
const FIRST: CheckAddressText = "example#first-check";
const SECOND: CheckAddressText = "example#second-check";

const clauseFor = (request: {
  readonly address: CheckAddressText;
  readonly module: string;
  readonly edition: Edition;
}): CheckBinding => ({
  address: request.address,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: PIECE_ROOT,
  checkSettings: {},
  edition: request.edition,
  settings: { module: request.module },
});

const RUN = {
  repoRoot: absoluteRootOf("/repo"),
  installRoot: absoluteRootOf("/install"),
  files: [ALPHA],
  trackedPaths: [ALPHA, CONFIG],
  answered: [],
  declaredConfigRoots: [],
  declaredConfigLookup: undefined,
  testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
} satisfies Omit<NamedEngineRunRequest, "bindings">;

const SOURCE = "const a = 1;\nlet b = 2;\n";

const fileTextOf = (request: { readonly read: FileTextPort["read"] }): FileTextPort => ({
  read: request.read,
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
  write: vi.fn<FileTextPort["write"]>(),
});

const modulesOf = (request: { readonly check: unknown }): ModuleLoaderPort => ({
  load: vi
    .fn<ModuleLoaderPort["load"]>()
    .mockResolvedValue({ outcome: "ok", value: { check: request.check } }),
});

const LET_POSITION = 13;

const letKeywordPiece: WalkerPiece = {
  prepare: () => ({
    outcome: "ok",
    value: {
      prepareFile: vi
        .fn<PreparedWalkerCheck["prepareFile"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            kind: "syntax",
            begin: ({ anchorAt }) => ({
              finish: () => [
                {
                  check: FIRST,
                  anchor: anchorAt({ position: LET_POSITION }),
                  snippet: "let b = 2;",
                },
                { check: FIRST, anchor: anchorAt({ position: 0 }), snippet: "const a = 1;" },
                {
                  check: SECOND,
                  anchor: anchorAt({ position: LET_POSITION }),
                  snippet: "let b = 2;",
                },
                { check: SECOND, anchor: anchorAt({ position: 0 }), snippet: "const a = 1;" },
              ],
            }),
          },
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            kind: "complete",
            hits: [{ check: FIRST, anchor: { line: 1, column: 0 }, snippet: CONFIG }],
          },
        })
        .mockReturnValue({ outcome: "ok", value: { kind: "skipped" } }),
      finish: () => ({
        outcome: "ok",
        value: [
          {
            check: SECOND,
            file: CONFIG,
            anchor: { line: 1, column: 0 },
            snippet: "repository-wide",
          },
        ],
      }),
    },
  }),
};

const firstClauseLetKeywordPiece: WalkerPiece = {
  prepare: () => ({
    outcome: "ok",
    value: {
      prepareFile: vi
        .fn<PreparedWalkerCheck["prepareFile"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            kind: "syntax",
            begin: ({ anchorAt }) => ({
              finish: () => [
                {
                  check: FIRST,
                  anchor: anchorAt({ position: LET_POSITION }),
                  snippet: "let b = 2;",
                },
                { check: FIRST, anchor: anchorAt({ position: 0 }), snippet: "const a = 1;" },
              ],
            }),
          },
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            kind: "complete",
            hits: [{ check: FIRST, anchor: { line: 1, column: 0 }, snippet: CONFIG }],
          },
        })
        .mockReturnValue({ outcome: "ok", value: { kind: "skipped" } }),
      finish: () => ({
        outcome: "ok",
        value: [
          {
            check: SECOND,
            file: CONFIG,
            anchor: { line: 1, column: 0 },
            snippet: "repository-wide",
          },
        ],
      }),
    },
  }),
};

const runnerWith = (request: {
  readonly fileText: FileTextPort;
  readonly modules: ModuleLoaderPort;
}) =>
  createWalkerRunner({
    fileText: request.fileText,
    modules: request.modules,
    path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
    parse: defaultParsePort,
    entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>().mockReturnValue("absent") },
  });

const skippingPrepare = () =>
  vi.fn<WalkerPiece["prepare"]>().mockReturnValue({
    outcome: "ok",
    value: {
      prepareFile: vi
        .fn<PreparedWalkerCheck["prepareFile"]>()
        .mockReturnValue({ outcome: "ok", value: { kind: "skipped" } }),
      finish: vi.fn<PreparedWalkerCheck["finish"]>().mockReturnValue({ outcome: "ok", value: [] }),
    },
  });

it("loads TypeScript 6 from the development install", async () => {
  const loaded = await loadParsePort({
    peers: defaultTypeScriptPeers({
      installRoot: `undefined/../../../../..`,
      installForm: "source",
    }),
  });

  expect(loaded).toMatchObject({
    outcome: "ok",
    value: { syntaxApi: { version: expect.stringMatching(/^6\./) } },
  });
});

describe("createWalkerRunner run", () => {
  it("walks every tracked path and reports each file's hits in source then clause order, then each piece's finishing hits", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstClause = clauseFor({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const secondClause = clauseFor({
      address: SECOND,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const runner = runnerWith({
      fileText: fileTextOf({
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: SOURCE }),
      }),
      modules: modulesOf({ check: letKeywordPiece }),
    });

    const runOutcome = await runner.run({ ...RUN, bindings: [firstClause, secondClause] });

    expect(runOutcome).toEqual({
      outcome: "ok",
      value: {
        projection: "none",
        slices: [],
        nestedConfigurations: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        hits: [
          { check: FIRST, file: ALPHA, anchor: { line: 1, column: 0 }, snippet: "const a = 1;" },
          { check: SECOND, file: ALPHA, anchor: { line: 1, column: 0 }, snippet: "const a = 1;" },
          { check: FIRST, file: ALPHA, anchor: { line: 2, column: 0 }, snippet: "let b = 2;" },
          { check: SECOND, file: ALPHA, anchor: { line: 2, column: 0 }, snippet: "let b = 2;" },
          { check: FIRST, file: CONFIG, anchor: { line: 1, column: 0 }, snippet: CONFIG },
          {
            check: SECOND,
            file: CONFIG,
            anchor: { line: 1, column: 0 },
            snippet: "repository-wide",
          },
        ],
        nativeExceptions: [],
        inapplicable: [],
        measured: [
          { check: FIRST, file: ALPHA },
          { check: SECOND, file: ALPHA },
          { check: FIRST, file: CONFIG },
          { check: SECOND, file: CONFIG },
        ],
      },
    });
  });

  it("names skipped pairs separately from completed measurements", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstClause = clauseFor({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const secondClause = clauseFor({
      address: SECOND,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const runOutcome = await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: { prepare: skippingPrepare() } }),
    }).run({ ...RUN, bindings: [firstClause, secondClause] });

    expect(runOutcome).toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [],
        measured: [],
        inapplicable: [
          { check: FIRST, file: ALPHA },
          { check: SECOND, file: ALPHA },
          { check: FIRST, file: CONFIG },
          { check: SECOND, file: CONFIG },
        ],
        projection: "none",
        slices: [],
        nestedConfigurations: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
      },
    });
  });

  it("reads a file under the repository root", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstClause = clauseFor({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const secondClause = clauseFor({
      address: SECOND,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: SOURCE });

    await runnerWith({
      fileText: fileTextOf({ read }),
      modules: modulesOf({ check: letKeywordPiece }),
    }).run({ ...RUN, bindings: [firstClause, secondClause] });

    expect(read.mock.calls).toEqual([[{ path: "/repo/src/alpha.ts" }]]);
  });

  it("loads a module two bindings share once from the piece folder and prepares it with both bindings over the tracked paths", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstClause = clauseFor({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const secondClause = clauseFor({
      address: SECOND,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const prepare = vi.fn<WalkerPiece["prepare"]>().mockReturnValue({
      outcome: "ok",
      value: {
        prepareFile: vi
          .fn<PreparedWalkerCheck["prepareFile"]>()
          .mockReturnValue({ outcome: "ok", value: { kind: "skipped" } }),
        finish: vi
          .fn<PreparedWalkerCheck["finish"]>()
          .mockReturnValue({ outcome: "ok", value: [] }),
      },
    });
    const modules = modulesOf({ check: { prepare } });

    await runnerWith({ fileText: fileTextOf({ read: vi.fn() }), modules }).run({
      ...RUN,
      bindings: [firstClause, secondClause],
    });

    expect(modules.load).toHaveBeenCalledExactlyOnceWith({
      path: "/install/mechanisms/audit/XX-1/shared.ts",
    });
    expect(prepare).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        bindings: [firstClause, secondClause],
        repository: expect.objectContaining({ files: [ALPHA, CONFIG] }),
      }),
    );
  });

  it("prepares each piece over the disk around the repository root", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstClause = clauseFor({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const secondClause = clauseFor({
      address: SECOND,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const prepare = skippingPrepare();

    await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: { prepare } }),
    }).run({ ...RUN, bindings: [firstClause, secondClause] });

    expect(prepare).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        repository: expect.objectContaining({ disk: expect.objectContaining({ root: "/repo" }) }),
      }),
    );
  });

  it("prepares each piece with the test files the run declares", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstClause = clauseFor({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const prepare = skippingPrepare();

    await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: { prepare } }),
    }).run({
      repoRoot: absoluteRootOf("/repo"),
      installRoot: absoluteRootOf("/install"),
      files: [ALPHA],
      trackedPaths: [ALPHA],
      answered: [],
      declaredConfigRoots: [],
      declaredConfigLookup: undefined,
      testFiles: {
        suffixes: ["spec"],
        folders: ["__tests__"],
        integrationSuffixes: ["integration"],
      },
      bindings: [firstClause],
    });

    expect(prepare).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        repository: expect.objectContaining({
          testFiles: {
            suffixes: ["spec"],
            folders: ["__tests__"],
            integrationSuffixes: ["integration"],
          },
        }),
      }),
    );
  });

  it("is piece-invalid without loading anything when a clause's settings name a module outside its piece folder", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const modules = modulesOf({ check: letKeywordPiece });

    const outcome = await runnerWith({ fileText: fileTextOf({ read: vi.fn() }), modules }).run({
      ...RUN,
      bindings: [
        clauseFor({ address: FIRST, module: "../escape.ts", edition: firstEdition.value }),
      ],
    });

    expect(outcome).toEqual({
      outcome: "failed",
      error: { kind: "piece-invalid", pieceRoot: PIECE_ROOT, detail: expect.any(String) },
    });
    expect(modules.load).not.toHaveBeenCalled();
  });

  it("is file-unreadable with the port's detail when a file a piece reads cannot be read", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstClause = clauseFor({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const secondClause = clauseFor({
      address: SECOND,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "unreadable", path: "/repo/src/alpha.ts", detail: "denied" },
    });

    const runOutcome = await runnerWith({
      fileText: fileTextOf({ read }),
      modules: modulesOf({ check: letKeywordPiece }),
    }).run({ ...RUN, bindings: [firstClause, secondClause] });

    expect(runOutcome).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", file: ALPHA, detail: "denied" },
    });
  });

  it("is piece-invalid when a piece's finish throws", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstClause = clauseFor({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const secondClause = clauseFor({
      address: SECOND,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const throwingPiece: WalkerPiece = {
      prepare: () => ({
        outcome: "ok",
        value: {
          prepareFile: () => ({ outcome: "ok", value: { kind: "skipped" } }),
          finish: () => assert.fail("finish broke"),
        },
      }),
    };

    const runOutcome = await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: throwingPiece }),
    }).run({ ...RUN, bindings: [firstClause, secondClause] });

    expect(runOutcome).toEqual({
      outcome: "failed",
      error: { kind: "piece-invalid", pieceRoot: PIECE_ROOT, detail: "finish broke" },
    });
  });
});

const EXPECTATION = "@ts-expect-" + "error";
const IGNORE = "@ts-" + "ignore";
const NOCHECK = "@ts-" + "nocheck";
const BETA = repoPathOf("src/beta.ts");
const SKIPPED = repoPathOf("src/skipped.ts");

const DIRECTIVE_SOURCE = `// ${NOCHECK}\n// ${EXPECTATION} legacy\nexport const a: number = "x";\n// ${IGNORE} reason (#42)\nexport const b = 1;\n// ordinary\n`;

const SYNTAX_FILE: Result<PreparedFileCheck, PieceFailure> = {
  outcome: "ok",
  value: { kind: "syntax", begin: () => ({ finish: () => [] }) },
};

const SKIPPED_FILE: Result<PreparedFileCheck, PieceFailure> = {
  outcome: "ok",
  value: { kind: "skipped" },
};

const pieceReadingAlphaThenBeta = (): WalkerPiece => ({
  prepare: vi.fn<WalkerPiece["prepare"]>().mockReturnValue({
    outcome: "ok",
    value: {
      prepareFile: vi
        .fn<PreparedWalkerCheck["prepareFile"]>()
        .mockReturnValueOnce(SYNTAX_FILE)
        .mockReturnValueOnce(SYNTAX_FILE)
        .mockReturnValue(SKIPPED_FILE),
      finish: vi.fn<PreparedWalkerCheck["finish"]>().mockReturnValue({ outcome: "ok", value: [] }),
    },
  }),
});

const escapingClause = (request: {
  readonly address: CheckAddressText;
  readonly escapingDirectives: readonly string[];
  readonly edition: Edition;
}): CheckBinding => ({
  ...clauseFor({ address: request.address, module: "shared.ts", edition: request.edition }),
  settings: { module: "shared.ts", escapingDirectives: request.escapingDirectives },
});

const directiveRun = (request: { readonly bindings: readonly CheckBinding[] }) =>
  runnerWith({
    fileText: fileTextOf({
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValue({ outcome: "ok", value: DIRECTIVE_SOURCE }),
    }),
    modules: modulesOf({ check: pieceReadingAlphaThenBeta() }),
  }).run({
    ...RUN,
    files: [ALPHA, BETA, SKIPPED],
    trackedPaths: [ALPHA, BETA, SKIPPED, CONFIG],
    bindings: request.bindings,
  });

const inlineDisable = (request: {
  readonly check: CheckAddressText;
  readonly file: typeof ALPHA;
  readonly line: number;
  readonly text: string;
}) => ({
  kind: "inline-disable",
  ...request,
  reach: "one-check",
});

const BOTH_CLAUSES_ON_ALPHA_AND_BETA = [
  { check: FIRST, file: ALPHA },
  { check: SECOND, file: ALPHA },
  { check: FIRST, file: BETA },
  { check: SECOND, file: BETA },
];
const BOTH_CLAUSES_ON_SKIPPED_PATHS = [
  { check: FIRST, file: SKIPPED },
  { check: SECOND, file: SKIPPED },
  { check: FIRST, file: CONFIG },
  { check: SECOND, file: CONFIG },
];

describe("createWalkerRunner run, type directives a clause declares as its escapes", () => {
  it("reports each declared directive, tracked reference or not, as an inline disable of that clause in every file its piece reads", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const directiveOutcome = await directiveRun({
      bindings: [
        escapingClause({
          address: FIRST,
          escapingDirectives: [EXPECTATION, IGNORE, NOCHECK],
          edition: firstEdition.value,
        }),
      ],
    });

    expect(directiveOutcome).toEqual({
      outcome: "ok",
      value: {
        projection: "none",
        slices: [],
        nestedConfigurations: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        hits: [],
        nativeExceptions: [
          inlineDisable({ check: FIRST, file: ALPHA, line: 1, text: `// ${NOCHECK}` }),
          inlineDisable({ check: FIRST, file: ALPHA, line: 2, text: `// ${EXPECTATION} legacy` }),
          inlineDisable({ check: FIRST, file: ALPHA, line: 4, text: `// ${IGNORE} reason (#42)` }),
          inlineDisable({ check: FIRST, file: BETA, line: 1, text: `// ${NOCHECK}` }),
          inlineDisable({ check: FIRST, file: BETA, line: 2, text: `// ${EXPECTATION} legacy` }),
          inlineDisable({ check: FIRST, file: BETA, line: 4, text: `// ${IGNORE} reason (#42)` }),
        ],
        measured: [
          { check: FIRST, file: ALPHA },
          { check: FIRST, file: BETA },
        ],
        inapplicable: [
          { check: FIRST, file: SKIPPED },
          { check: FIRST, file: CONFIG },
        ],
      },
    });
  });

  it("reports only the directives each clause declares, and none for a clause that declares none", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const directiveOutcome = await directiveRun({
      bindings: [
        escapingClause({
          address: FIRST,
          escapingDirectives: [IGNORE],
          edition: firstEdition.value,
        }),
        clauseFor({ address: SECOND, module: "shared.ts", edition: firstEdition.value }),
      ],
    });

    expect(directiveOutcome).toEqual({
      outcome: "ok",
      value: {
        projection: "none",
        slices: [],
        nestedConfigurations: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        hits: [],
        nativeExceptions: [
          inlineDisable({ check: FIRST, file: ALPHA, line: 4, text: `// ${IGNORE} reason (#42)` }),
          inlineDisable({ check: FIRST, file: BETA, line: 4, text: `// ${IGNORE} reason (#42)` }),
        ],
        measured: BOTH_CLAUSES_ON_ALPHA_AND_BETA,
        inapplicable: BOTH_CLAUSES_ON_SKIPPED_PATHS,
      },
    });
  });
});

describe("createWalkerRunner run, type directives several bindings or conform meet", () => {
  it("reports one inline disable per declaring clause, in clause order, for a directive two bindings declare", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const directiveOutcome = await directiveRun({
      bindings: [
        escapingClause({
          address: FIRST,
          escapingDirectives: [EXPECTATION],
          edition: firstEdition.value,
        }),
        escapingClause({
          address: SECOND,
          escapingDirectives: [EXPECTATION],
          edition: firstEdition.value,
        }),
      ],
    });

    expect(directiveOutcome).toEqual({
      outcome: "ok",
      value: {
        projection: "none",
        slices: [],
        nestedConfigurations: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        hits: [],
        nativeExceptions: [
          inlineDisable({ check: FIRST, file: ALPHA, line: 2, text: `// ${EXPECTATION} legacy` }),
          inlineDisable({ check: SECOND, file: ALPHA, line: 2, text: `// ${EXPECTATION} legacy` }),
          inlineDisable({ check: FIRST, file: BETA, line: 2, text: `// ${EXPECTATION} legacy` }),
          inlineDisable({ check: SECOND, file: BETA, line: 2, text: `// ${EXPECTATION} legacy` }),
        ],
        measured: BOTH_CLAUSES_ON_ALPHA_AND_BETA,
        inapplicable: BOTH_CLAUSES_ON_SKIPPED_PATHS,
      },
    });
  });

  it("gives conform's verdict no line for a directive", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const runner = runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: pieceReadingAlphaThenBeta() }),
    });

    const conformance = await runner.conform({
      binding: escapingClause({
        address: FIRST,
        escapingDirectives: [IGNORE],
        edition: firstEdition.value,
      }),
      cases: [
        { name: "a directive", fileName: ALPHA, source: DIRECTIVE_SOURCE, expectedLines: [] },
      ],
    });

    expect(conformance).toEqual({
      outcome: "ok",
      value: [{ caseName: "a directive", flaggedLines: [] }],
    });
  });

  it("is piece-invalid when a clause declares an escape the compiler does not honour", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const directiveOutcome = await directiveRun({
      bindings: [
        escapingClause({
          address: FIRST,
          escapingDirectives: ["@ts-check"],
          edition: firstEdition.value,
        }),
      ],
    });

    expect(directiveOutcome).toEqual({
      outcome: "failed",
      error: { kind: "piece-invalid", pieceRoot: PIECE_ROOT, detail: expect.any(String) },
    });
  });
});

describe("createWalkerRunner conform", () => {
  it("returns each case's flagged lines in case order from its own source, reading no file", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstClause = clauseFor({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const read = vi.fn<FileTextPort["read"]>();
    const runner = runnerWith({
      fileText: fileTextOf({ read }),
      modules: modulesOf({ check: firstClauseLetKeywordPiece }),
    });

    const conformance = await runner.conform({
      binding: firstClause,
      cases: [
        { name: "let on line two", fileName: ALPHA, source: SOURCE, expectedLines: [1, 2] },
        { name: "let on line one", fileName: ALPHA, source: "let b = 2;", expectedLines: [1] },
      ],
    });

    expect(conformance).toEqual({
      outcome: "ok",
      value: [
        { caseName: "let on line two", flaggedLines: [1, 2] },
        { caseName: "let on line one", flaggedLines: [1] },
      ],
    });
    expect(read).not.toHaveBeenCalled();
  });

  it("prepares each case over a disk holding only that case's file under the case root", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstClause = clauseFor({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const prepare = skippingPrepare();

    await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: { prepare } }),
    }).conform({
      binding: firstClause,
      cases: [{ name: "config", fileName: CONFIG, source: "{}", expectedLines: [] }],
    });

    expect(prepare).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        repository: expect.objectContaining({ disk: expect.objectContaining({ root: CASE_ROOT }) }),
      }),
    );
  });

  it("prepares each case with the default test files, which count only .test files", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstClause = clauseFor({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const prepare = skippingPrepare();

    await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: { prepare } }),
    }).conform({
      binding: firstClause,
      cases: [{ name: "config", fileName: CONFIG, source: "{}", expectedLines: [] }],
    });

    expect(prepare).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        repository: expect.objectContaining({
          testFiles: {
            suffixes: ["test", "spec"],
            folders: [],
            integrationSuffixes: ["integration"],
          },
        }),
      }),
    );
  });

  it("prepares each case over a repository holding only that case's file", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstClause = clauseFor({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const prepare = vi.fn<WalkerPiece["prepare"]>().mockReturnValue({
      outcome: "ok",
      value: {
        prepareFile: vi
          .fn<PreparedWalkerCheck["prepareFile"]>()
          .mockReturnValue({ outcome: "ok", value: { kind: "skipped" } }),
        finish: vi
          .fn<PreparedWalkerCheck["finish"]>()
          .mockReturnValue({ outcome: "ok", value: [] }),
      },
    });

    await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: { prepare } }),
    }).conform({
      binding: firstClause,
      cases: [{ name: "config", fileName: CONFIG, source: "{}", expectedLines: [] }],
    });

    expect(prepare).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        bindings: [firstClause],
        repository: expect.objectContaining({ files: [CONFIG] }),
      }),
    );
  });
});
