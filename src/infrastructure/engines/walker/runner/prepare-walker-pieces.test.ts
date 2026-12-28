import { assert, describe, expect, it, vi } from "vitest";

import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import type { Result } from "../../../../domain/result.ts";
import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import type { PieceFailure } from "../../../../domain/runner/piece-failure-types.ts";
import type { Layer } from "../../../../domain/settings/conventions.ts";
import { everyOk } from "../../../../domain/settings/every-ok.ts";
import { textsDisk } from "./pieces/walker-disk.ts";
import type {
  PerFileWalkerPiece,
  PreparedPerFileCheck,
  PreparedWalkerCheck,
  WalkerFile,
  WholeRunWalkerPiece,
  WalkerRepository,
} from "./pieces/walker-piece.ts";
import {
  createConventionsByReaders,
  mapPieceToRoot,
  type MapBindingsToConventions,
  prepareWalkerPieces,
} from "./prepare-walker-pieces.ts";
import { defaultTypeScriptPeers, loadParsePort } from "./toolchain/typescript-toolchain.ts";

const PIECE_ROOT = "/install/infrastructure/engines/walker/loop-keyword/loop-statement";
const FIRST_MODULE = "/install/infrastructure/engines/walker/loop-keyword/loop-statement/first.ts";
const SECOND_MODULE =
  "/install/infrastructure/engines/walker/loop-keyword/loop-statement/second.ts";
const ALPHA = "src/alpha.ts";
const BETA = "src/beta.ts";
const loadedParsePort = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../..`,
    installForm: "source",
  }),
});

const REPOSITORY = {
  readPresence: () => "present",
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
  disk: textsDisk({ root: "/repo", texts: {} }),
  testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
} satisfies Omit<WalkerRepository, "files">;

const FIRST_BINDING = {
  address: "example#first-check",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: PIECE_ROOT,
  settingValues: {},
  settings: { module: "first.ts" },
} satisfies Omit<CheckBinding, "edition">;

const SECOND_BINDING = {
  address: "example#second-check",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: PIECE_ROOT,
  settingValues: {},
  settings: { module: "second.ts" },
} satisfies Omit<CheckBinding, "edition">;

const THIRD_BINDING = {
  address: "example#third-check",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: PIECE_ROOT,
  settingValues: {},
  settings: { module: "first.ts" },
} satisfies Omit<CheckBinding, "edition">;

const preparedCheck = (): PreparedWalkerCheck => ({
  createFileCheck: vi.fn<PreparedWalkerCheck["createFileCheck"]>().mockReturnValue({
    outcome: "ok",
    value: { kind: "skipped" },
  }),
  readHits: vi.fn<PreparedWalkerCheck["readHits"]>().mockReturnValue({
    outcome: "ok",
    value: [],
  }),
});

describe("prepareWalkerPieces", () => {
  it("loads the typescript line from the development install", () => {
    assert(
      loadedParsePort.outcome === "ok",
      "the typescript line loads from the development install",
    );

    expect(loadedParsePort.value.syntaxApi.version).toMatch(/^6\./);
  });

  it("returns every prepared piece in first-module encounter order", async () => {
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const beta = createRepoPath(BETA);
    assert(beta.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstBinding: CheckBinding = { ...FIRST_BINDING, edition: firstEdition.value };
    const secondBinding: CheckBinding = { ...SECOND_BINDING, edition: firstEdition.value };
    const thirdBinding: CheckBinding = { ...THIRD_BINDING, edition: firstEdition.value };
    assert(loadedParsePort.outcome === "ok");
    const firstCheck = preparedCheck();
    const secondCheck = preparedCheck();
    const firstPreparation = vi.fn<WholeRunWalkerPiece["createPreparedCheck"]>().mockReturnValue({
      outcome: "ok",
      value: firstCheck,
    });
    const secondPreparation = vi.fn<WholeRunWalkerPiece["createPreparedCheck"]>().mockReturnValue({
      outcome: "ok",
      value: secondCheck,
    });
    const load = vi
      .fn<ModuleLoaderPort["load"]>()
      .mockResolvedValueOnce({
        outcome: "ok",
        value: { check: { createPreparedCheck: firstPreparation } },
      })
      .mockResolvedValueOnce({
        outcome: "ok",
        value: { check: { createPreparedCheck: secondPreparation } },
      });

    const preparation = await prepareWalkerPieces({
      selected: [
        { modulePath: FIRST_MODULE, binding: firstBinding },
        { modulePath: SECOND_MODULE, binding: secondBinding },
        { modulePath: FIRST_MODULE, binding: thirdBinding },
      ],
      repository: { ...REPOSITORY, files: [alpha.value, beta.value] },
      mapBindingsToConventions: () => ({}),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });

    expect(preparation).toEqual({
      outcome: "ok",
      value: [
        {
          modulePath: FIRST_MODULE,
          bindings: [firstBinding, thirdBinding],
          check: {
            createFileCheck: expect.any(Function),
            readHits: expect.any(Function),
          },
        },
        {
          modulePath: SECOND_MODULE,
          bindings: [secondBinding],
          check: {
            createFileCheck: expect.any(Function),
            readHits: expect.any(Function),
          },
        },
      ],
    });
  });

  it("prepares a per-file piece from the test files and conventions alone, with no finished hits", async () => {
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const binding: CheckBinding = { ...FIRST_BINDING, edition: firstEdition.value };
    const domainFolder = createRepoPath("src/domain");
    assert(domainFolder.outcome === "ok");
    const layers: readonly Layer[] = [
      { name: "domain", role: "domain", folders: [domainFolder.value], reaches: [] },
    ];
    const createFileCheck = vi.fn<PreparedPerFileCheck["createFileCheck"]>();
    const createPerFileCheck = vi
      .fn<PerFileWalkerPiece["createPerFileCheck"]>()
      .mockReturnValue({ outcome: "ok", value: { createFileCheck } });
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { check: { createPerFileCheck } },
    });

    const preparation = await prepareWalkerPieces({
      selected: [{ modulePath: FIRST_MODULE, binding }],
      repository: { ...REPOSITORY, files: [alpha.value] },
      mapBindingsToConventions: () => ({
        layers,
        uncheckedFiles: [alpha.value],
        generated: [{ files: ["src/generated/**"], outsideParty: "openapi" }],
        fixtures: [{ folders: ["."], names: ["fixtures"] }],
      }),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });

    expect(createPerFileCheck.mock.calls).toEqual([
      [
        {
          bindings: [binding],
          syntaxApi: loadedParsePort.value.syntaxApi,
          testFiles: REPOSITORY.testFiles,
          layers,
          generated: [{ files: ["src/generated/**"], outsideParty: "openapi" }],
          fixtures: [{ folders: ["."], names: ["fixtures"] }],
        },
      ],
    ]);
    expect(preparation).toEqual({
      outcome: "ok",
      value: [
        {
          modulePath: FIRST_MODULE,
          bindings: [binding],
          check: { createFileCheck: expect.any(Function) },
        },
      ],
    });
  });

  it("loads each distinct module once", async () => {
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const beta = createRepoPath(BETA);
    assert(beta.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const firstCheck = preparedCheck();
    const secondCheck = preparedCheck();
    const firstPreparation = vi.fn<WholeRunWalkerPiece["createPreparedCheck"]>().mockReturnValue({
      outcome: "ok",
      value: firstCheck,
    });
    const secondPreparation = vi.fn<WholeRunWalkerPiece["createPreparedCheck"]>().mockReturnValue({
      outcome: "ok",
      value: secondCheck,
    });
    const load = vi
      .fn<ModuleLoaderPort["load"]>()
      .mockResolvedValueOnce({
        outcome: "ok",
        value: { check: { createPreparedCheck: firstPreparation } },
      })
      .mockResolvedValueOnce({
        outcome: "ok",
        value: { check: { createPreparedCheck: secondPreparation } },
      });

    const preparation = await prepareWalkerPieces({
      selected: [
        { modulePath: FIRST_MODULE, binding: { ...FIRST_BINDING, edition: firstEdition.value } },
        { modulePath: SECOND_MODULE, binding: { ...SECOND_BINDING, edition: firstEdition.value } },
        { modulePath: FIRST_MODULE, binding: { ...THIRD_BINDING, edition: firstEdition.value } },
      ],
      repository: { ...REPOSITORY, files: [alpha.value, beta.value] },
      mapBindingsToConventions: () => ({}),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });

    expect(preparation.outcome).toBe("ok");
    expect(load).toHaveBeenCalledTimes(2);
    expect(load).toHaveBeenCalledWith({ path: FIRST_MODULE });
    expect(load).toHaveBeenCalledWith({ path: SECOND_MODULE });
  });

  it("prepares each distinct module once with its ordered bindings", async () => {
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const beta = createRepoPath(BETA);
    assert(beta.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstBinding: CheckBinding = { ...FIRST_BINDING, edition: firstEdition.value };
    const secondBinding: CheckBinding = { ...SECOND_BINDING, edition: firstEdition.value };
    const thirdBinding: CheckBinding = { ...THIRD_BINDING, edition: firstEdition.value };
    assert(loadedParsePort.outcome === "ok");
    const firstPreparation = vi
      .fn<WholeRunWalkerPiece["createPreparedCheck"]>()
      .mockReturnValue({ outcome: "ok", value: preparedCheck() });
    const secondPreparation = vi
      .fn<WholeRunWalkerPiece["createPreparedCheck"]>()
      .mockReturnValue({ outcome: "ok", value: preparedCheck() });
    const load = vi
      .fn<ModuleLoaderPort["load"]>()
      .mockResolvedValueOnce({
        outcome: "ok",
        value: { check: { createPreparedCheck: firstPreparation } },
      })
      .mockResolvedValueOnce({
        outcome: "ok",
        value: { check: { createPreparedCheck: secondPreparation } },
      });

    const preparation = await prepareWalkerPieces({
      selected: [
        { modulePath: FIRST_MODULE, binding: firstBinding },
        { modulePath: SECOND_MODULE, binding: secondBinding },
        { modulePath: FIRST_MODULE, binding: thirdBinding },
      ],
      repository: { ...REPOSITORY, files: [alpha.value, beta.value] },
      mapBindingsToConventions: () => ({}),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });

    expect(preparation.outcome).toBe("ok");
    expect(firstPreparation.mock.calls).toEqual([
      [
        {
          bindings: [firstBinding, thirdBinding],
          repository: { ...REPOSITORY, files: [ALPHA, BETA] },
          syntaxApi: loadedParsePort.value.syntaxApi,
        },
      ],
    ]);
    expect(secondPreparation.mock.calls).toEqual([
      [
        {
          bindings: [secondBinding],
          repository: { ...REPOSITORY, files: [ALPHA, BETA] },
          syntaxApi: loadedParsePort.value.syntaxApi,
        },
      ],
    ]);
  });

  it("carries a binding's need for types to its prepared piece, apart from the same module read without types", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const binding: CheckBinding = { ...FIRST_BINDING, edition: firstEdition.value };
    const typed: CheckBinding = { ...binding, typeNeed: "needs-types" };
    const createPreparedCheck = () => ({ outcome: "ok", value: preparedCheck() });
    const load = vi
      .fn<ModuleLoaderPort["load"]>()
      .mockResolvedValue({ outcome: "ok", value: { check: { createPreparedCheck } } });

    const preparation = await prepareWalkerPieces({
      selected: [
        { modulePath: FIRST_MODULE, binding: typed },
        { modulePath: FIRST_MODULE, binding },
      ],
      repository: { ...REPOSITORY, files: [] },
      mapBindingsToConventions: () => ({}),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });

    const check = { createFileCheck: expect.any(Function), readHits: expect.any(Function) };

    expect(preparation).toEqual({
      outcome: "ok",
      value: [
        { modulePath: FIRST_MODULE, bindings: [typed], check, typeNeed: "needs-types" },
        { modulePath: FIRST_MODULE, bindings: [binding], check },
      ],
    });
  });

  it("prepares a module once for each scope its bindings declare", async () => {
    const paths = everyOk({ entries: [ALPHA] as const, resolve: (text) => createRepoPath(text) });
    assert(paths.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const everywhere: CheckBinding = { ...FIRST_BINDING, edition: edition.value };
    const inTests: CheckBinding = { ...THIRD_BINDING, scope: "tests", edition: edition.value };
    assert(loadedParsePort.outcome === "ok");
    const createPreparedCheck = vi
      .fn<WholeRunWalkerPiece["createPreparedCheck"]>()
      .mockReturnValue({ outcome: "ok", value: preparedCheck() });
    const load = vi
      .fn<ModuleLoaderPort["load"]>()
      .mockResolvedValue({ outcome: "ok", value: { check: { createPreparedCheck } } });

    const preparation = await prepareWalkerPieces({
      selected: [
        { modulePath: FIRST_MODULE, binding: everywhere },
        { modulePath: FIRST_MODULE, binding: inTests },
      ],
      repository: { ...REPOSITORY, files: paths.value },
      mapBindingsToConventions: () => ({}),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });

    expect(preparation.outcome).toBe("ok");
    expect(createPreparedCheck.mock.calls).toEqual([
      [
        {
          bindings: [everywhere],
          repository: { ...REPOSITORY, files: paths.value },
          syntaxApi: loadedParsePort.value.syntaxApi,
        },
      ],
      [
        {
          bindings: [inTests],
          repository: { ...REPOSITORY, files: paths.value },
          syntaxApi: loadedParsePort.value.syntaxApi,
        },
      ],
    ]);
  });

  it("skips a file outside a binding's scope without asking its piece", async () => {
    const production = createRepoPath("src/alpha.ts");
    assert(production.outcome === "ok");
    const test = createRepoPath("src/alpha.test.ts");
    assert(test.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const binding: CheckBinding = { ...FIRST_BINDING, scope: "tests", edition: edition.value };
    assert(loadedParsePort.outcome === "ok");
    const createFileCheck = vi
      .fn<PreparedWalkerCheck["createFileCheck"]>()
      .mockReturnValue({ outcome: "ok", value: { kind: "complete", hits: [] } });
    const readHits = vi
      .fn<PreparedWalkerCheck["readHits"]>()
      .mockReturnValue({ outcome: "ok", value: [] });
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: {
        check: {
          createPreparedCheck: () => ({ outcome: "ok", value: { createFileCheck, readHits } }),
        },
      },
    });
    const preparation = await prepareWalkerPieces({
      selected: [{ modulePath: FIRST_MODULE, binding }],
      repository: { ...REPOSITORY, files: [production.value, test.value] },
      mapBindingsToConventions: () => ({}),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });
    assert(preparation.outcome === "ok");
    const [piece] = preparation.value;
    assert(piece !== undefined);
    const productionFile: WalkerFile = {
      file: production.value,
      readText: () => ({ outcome: "ok", value: "" }),
    };
    const testFile: WalkerFile = {
      file: test.value,
      readText: () => ({ outcome: "ok", value: "" }),
    };

    const outsideScope = piece.check.createFileCheck(productionFile);
    const insideScope = piece.check.createFileCheck(testFile);

    expect(outsideScope).toStrictEqual({ outcome: "ok", value: { kind: "skipped" } });
    expect(insideScope).toStrictEqual({ outcome: "ok", value: { kind: "complete", hits: [] } });
    expect(createFileCheck.mock.calls).toEqual([[testFile]]);
  });

  it("scopes a binding by the test files the repository declares, not by the default suffixes", async () => {
    const defaultSuffixed = createRepoPath("src/alpha.test.ts");
    assert(defaultSuffixed.outcome === "ok");
    const inTestsFolder = createRepoPath("src/__tests__/alpha.ts");
    assert(inTestsFolder.outcome === "ok");
    const declaredSuffixed = createRepoPath("src/alpha.check.ts");
    assert(declaredSuffixed.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const binding: CheckBinding = { ...FIRST_BINDING, scope: "tests", edition: edition.value };
    assert(loadedParsePort.outcome === "ok");
    const createFileCheck = vi
      .fn<PreparedWalkerCheck["createFileCheck"]>()
      .mockReturnValue({ outcome: "ok", value: { kind: "complete", hits: [] } });
    const readHits: PreparedWalkerCheck["readHits"] = () => ({ outcome: "ok", value: [] });
    const prepared = { createFileCheck, readHits };
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { check: { createPreparedCheck: () => ({ outcome: "ok", value: prepared }) } },
    });
    const preparation = await prepareWalkerPieces({
      selected: [{ modulePath: FIRST_MODULE, binding }],
      repository: {
        ...REPOSITORY,
        files: [defaultSuffixed.value, inTestsFolder.value, declaredSuffixed.value],
        testFiles: { suffixes: ["check"], folders: ["__tests__"], integrationSuffixes: [] },
      },
      mapBindingsToConventions: () => ({}),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });
    assert(preparation.outcome === "ok");
    const [piece] = preparation.value;
    assert(piece !== undefined);
    const productionFile: WalkerFile = {
      file: defaultSuffixed.value,
      readText: () => ({ outcome: "ok", value: "" }),
    };
    const folderTest: WalkerFile = {
      file: inTestsFolder.value,
      readText: () => ({ outcome: "ok", value: "" }),
    };
    const suffixTest: WalkerFile = {
      file: declaredSuffixed.value,
      readText: () => ({ outcome: "ok", value: "" }),
    };

    const outsideScope = piece.check.createFileCheck(productionFile);
    const inFolder = piece.check.createFileCheck(folderTest);
    const bySuffix = piece.check.createFileCheck(suffixTest);

    expect({ outsideScope, inFolder, bySuffix }).toStrictEqual({
      outsideScope: { outcome: "ok", value: { kind: "skipped" } },
      inFolder: { outcome: "ok", value: { kind: "complete", hits: [] } },
      bySuffix: { outcome: "ok", value: { kind: "complete", hits: [] } },
    });
    expect(createFileCheck.mock.calls).toEqual([[folderTest], [suffixTest]]);
  });

  it("reports an unloadable module as piece-invalid with its piece root and loader detail", async () => {
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const beta = createRepoPath(BETA);
    assert(beta.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "module-unloadable",
        path: FIRST_MODULE,
        detail: "SyntaxError",
      },
    });

    const preparation = await prepareWalkerPieces({
      selected: [
        { modulePath: FIRST_MODULE, binding: { ...FIRST_BINDING, edition: firstEdition.value } },
      ],
      repository: { ...REPOSITORY, files: [alpha.value, beta.value] },
      mapBindingsToConventions: () => ({}),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });

    expect(preparation).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: PIECE_ROOT,
        detail: { kind: "piece-module-unloadable", path: FIRST_MODULE, detail: "SyntaxError" },
      },
    });
  });

  it.each([
    {
      name: "missing check export",
      namespace: {},
      refused: { kind: "field-refused", path: ["check"], refusal: { kind: "missing" } },
    },
    {
      name: "non-callable preparation",
      namespace: { check: { createPreparedCheck: "createPreparedCheck" } },
      refused: {
        kind: "field-refused",
        path: ["check", "createPreparedCheck"],
        refusal: { kind: "wrong-type", type: "function" },
      },
    },
    {
      name: "both preparations",
      namespace: { check: { createPerFileCheck: () => ({}), createPreparedCheck: () => ({}) } },
      refused: {
        kind: "field-refused",
        path: ["check", "createPreparedCheck"],
        refusal: { kind: "key-not-allowed" },
      },
    },
    {
      name: "non-callable per-file preparation",
      namespace: { check: { createPerFileCheck: "createPerFileCheck" } },
      refused: {
        kind: "field-refused",
        path: ["check", "createPerFileCheck"],
        refusal: { kind: "wrong-type", type: "function" },
      },
    },
  ])("reports a module with $name as piece-invalid", async ({ namespace, refused }) => {
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const beta = createRepoPath(BETA);
    assert(beta.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: namespace,
    });

    const preparation = await prepareWalkerPieces({
      selected: [
        { modulePath: FIRST_MODULE, binding: { ...FIRST_BINDING, edition: firstEdition.value } },
      ],
      repository: { ...REPOSITORY, files: [alpha.value, beta.value] },
      mapBindingsToConventions: () => ({}),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });

    expect(preparation).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: PIECE_ROOT,
        detail: { kind: "walker-answer-refused", contract: "module-check", fields: [refused] },
      },
    });
  });

  it("propagates a failed preparation Result without replacing its affected-input failure", async () => {
    const beta = createRepoPath(BETA);
    assert(beta.outcome === "ok");
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const failedPreparation: Result<PreparedWalkerCheck, PieceFailure> = {
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        file: alpha.value,
        detail: "EACCES",
      },
    };
    const createPreparedCheck = vi
      .fn<WholeRunWalkerPiece["createPreparedCheck"]>()
      .mockReturnValue(failedPreparation);
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { check: { createPreparedCheck } },
    });

    const preparation = await prepareWalkerPieces({
      selected: [
        { modulePath: FIRST_MODULE, binding: { ...FIRST_BINDING, edition: firstEdition.value } },
      ],
      repository: { ...REPOSITORY, files: [alpha.value, beta.value] },
      mapBindingsToConventions: () => ({}),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });

    expect(preparation).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        file: ALPHA,
        detail: "EACCES",
      },
    });
  });

  it.each([
    {
      name: "finishing hits",
      returned: { outcome: "ok", value: { createFileCheck: () => ({}), readHits: () => ({}) } },
      refused: { path: ["value", "readHits"], refusal: { kind: "key-not-allowed" } },
    },
    {
      name: "no file check",
      returned: { outcome: "ok", value: {} },
      refused: { path: ["value", "createFileCheck"], refusal: { kind: "missing" } },
    },
  ])(
    "refuses a per-file check returned with $name, naming createPerFileCheck",
    async ({ returned, refused }) => {
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      assert(loadedParsePort.outcome === "ok");
      const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
        outcome: "ok",
        value: { check: { createPerFileCheck: () => returned } },
      });

      const preparation = await prepareWalkerPieces({
        selected: [
          { modulePath: FIRST_MODULE, binding: { ...FIRST_BINDING, edition: firstEdition.value } },
        ],
        repository: { ...REPOSITORY, files: [] },
        mapBindingsToConventions: () => ({}),
        syntaxApi: loadedParsePort.value.syntaxApi,
        modules: { load },
      });

      expect(preparation).toEqual({
        outcome: "failed",
        error: {
          kind: "piece-invalid",
          pieceRoot: PIECE_ROOT,
          detail: {
            kind: "walker-answer-refused",
            contract: "per-file-check",
            fields: [{ kind: "field-refused", ...refused }],
          },
        },
      });
    },
  );

  it("refuses a per-file check on a piece that reads types", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const binding: CheckBinding = {
      ...FIRST_BINDING,
      settings: { module: "first.ts", types: "read" },
      typeNeed: "needs-types",
      edition: firstEdition.value,
    };
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { check: { createPerFileCheck: () => ({}) } },
    });

    const preparation = await prepareWalkerPieces({
      selected: [{ modulePath: FIRST_MODULE, binding }],
      repository: { ...REPOSITORY, files: [] },
      mapBindingsToConventions: () => ({}),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });

    expect(preparation).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: PIECE_ROOT,
        detail: {
          kind: "walker-answer-refused",
          contract: "module-check",
          fields: [
            {
              kind: "field-refused",
              path: ["check", "createPerFileCheck"],
              refusal: { kind: "left-out-when-types-read" },
            },
          ],
        },
      },
    });
  });

  it("prepares a per-file check a piece holds on its prototype", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const createPerFileCheck = vi
      .fn<PerFileWalkerPiece["createPerFileCheck"]>()
      .mockReturnValue({ outcome: "ok", value: { createFileCheck: vi.fn() } });
    const heldOnPrototype = {};
    Reflect.setPrototypeOf(heldOnPrototype, { createPerFileCheck });
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { check: heldOnPrototype },
    });

    const preparation = await prepareWalkerPieces({
      selected: [
        { modulePath: FIRST_MODULE, binding: { ...FIRST_BINDING, edition: firstEdition.value } },
      ],
      repository: { ...REPOSITORY, files: [] },
      mapBindingsToConventions: () => ({}),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });

    expect(createPerFileCheck).toHaveBeenCalledOnce();
    expect(preparation.outcome).toBe("ok");
  });

  it("refuses a malformed prepared check returned by an otherwise callable piece", async () => {
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const beta = createRepoPath(BETA);
    assert(beta.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: {
        check: {
          createPreparedCheck: () => ({
            outcome: "ok",
            value: { createFileCheck: "createFileCheck", readHits: () => [] },
          }),
        },
      },
    });

    const preparation = await prepareWalkerPieces({
      selected: [
        { modulePath: FIRST_MODULE, binding: { ...FIRST_BINDING, edition: firstEdition.value } },
      ],
      repository: { ...REPOSITORY, files: [alpha.value, beta.value] },
      mapBindingsToConventions: () => ({}),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });

    expect(preparation).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: PIECE_ROOT,
        detail: {
          kind: "walker-answer-refused",
          contract: "prepared-check",
          fields: [
            {
              kind: "field-refused",
              path: ["value", "createFileCheck"],
              refusal: { kind: "wrong-type", type: "function" },
            },
          ],
        },
      },
    });
  });

  it("names every piece still on version 2 member names in one failure, with each old member and its new name", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const load = vi
      .fn<ModuleLoaderPort["load"]>()
      .mockResolvedValue({ outcome: "ok", value: { check: { prepare: () => ({}) } } });

    const preparation = await prepareWalkerPieces({
      selected: [
        { modulePath: FIRST_MODULE, binding: { ...FIRST_BINDING, edition: firstEdition.value } },
        {
          modulePath: "/team/banned-forms/index.ts",
          binding: {
            ...SECOND_BINDING,
            pieceRoot: "/team/banned-forms",
            edition: firstEdition.value,
          },
        },
      ],
      repository: { ...REPOSITORY, files: [] },
      mapBindingsToConventions: () => ({}),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });

    expect(preparation).toEqual({
      outcome: "failed",
      error: {
        kind: "pieces-on-old-names",
        pieces: [
          { pieceRoot: PIECE_ROOT, renamed: [{ old: "prepare", current: "createPreparedCheck" }] },
          {
            pieceRoot: "/team/banned-forms",
            renamed: [{ old: "prepare", current: "createPreparedCheck" }],
          },
        ],
      },
    });
  });

  it("names an old member a module's check holds beside createPreparedCheck", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: {
        check: {
          prepare: () => ({}),
          createPreparedCheck: () => ({
            outcome: "ok",
            value: { createFileCheck: () => ({}), readHits: () => [] },
          }),
        },
      },
    });

    const preparation = await prepareWalkerPieces({
      selected: [
        { modulePath: FIRST_MODULE, binding: { ...FIRST_BINDING, edition: firstEdition.value } },
      ],
      repository: { ...REPOSITORY, files: [] },
      mapBindingsToConventions: () => ({}),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });

    expect(preparation).toEqual({
      outcome: "failed",
      error: {
        kind: "pieces-on-old-names",
        pieces: [
          { pieceRoot: PIECE_ROOT, renamed: [{ old: "prepare", current: "createPreparedCheck" }] },
        ],
      },
    });
  });

  it("refuses a module whose check still exports createCheck, naming its piece", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const createCheck = vi.fn().mockReturnValue({
      outcome: "ok",
      value: { createFileCheck: () => ({}), readHits: () => [] },
    });
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { check: { createCheck } },
    });

    const preparation = await prepareWalkerPieces({
      selected: [
        { modulePath: FIRST_MODULE, binding: { ...FIRST_BINDING, edition: firstEdition.value } },
      ],
      repository: { ...REPOSITORY, files: [] },
      mapBindingsToConventions: () => ({}),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });

    expect(preparation).toEqual({
      outcome: "failed",
      error: { kind: "pieces-on-old-entry", pieceRoots: [PIECE_ROOT] },
    });
    expect(createCheck).not.toHaveBeenCalled();
  });

  it("names every piece still on the old entry in one failure", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const load = vi
      .fn<ModuleLoaderPort["load"]>()
      .mockResolvedValue({ outcome: "ok", value: { check: { createCheck: () => ({}) } } });

    const preparation = await prepareWalkerPieces({
      selected: [
        { modulePath: FIRST_MODULE, binding: { ...FIRST_BINDING, edition: firstEdition.value } },
        {
          modulePath: "/team/banned-forms/index.ts",
          binding: {
            ...SECOND_BINDING,
            pieceRoot: "/team/banned-forms",
            edition: firstEdition.value,
          },
        },
      ],
      repository: { ...REPOSITORY, files: [] },
      mapBindingsToConventions: () => ({}),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });

    expect(preparation).toEqual({
      outcome: "failed",
      error: { kind: "pieces-on-old-entry", pieceRoots: [PIECE_ROOT, "/team/banned-forms"] },
    });
  });

  it("names the pieces on version 2 member names first when others are on the old entry", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const load = vi
      .fn<ModuleLoaderPort["load"]>()
      .mockResolvedValueOnce({ outcome: "ok", value: { check: { createCheck: () => ({}) } } })
      .mockResolvedValueOnce({ outcome: "ok", value: { check: { prepare: () => ({}) } } });

    const preparation = await prepareWalkerPieces({
      selected: [
        { modulePath: FIRST_MODULE, binding: { ...FIRST_BINDING, edition: firstEdition.value } },
        {
          modulePath: "/team/banned-forms/index.ts",
          binding: {
            ...SECOND_BINDING,
            pieceRoot: "/team/banned-forms",
            edition: firstEdition.value,
          },
        },
      ],
      repository: { ...REPOSITORY, files: [] },
      mapBindingsToConventions: () => ({}),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });

    expect(preparation).toEqual({
      outcome: "failed",
      error: {
        kind: "pieces-on-old-names",
        pieces: [
          {
            pieceRoot: "/team/banned-forms",
            renamed: [{ old: "prepare", current: "createPreparedCheck" }],
          },
        ],
      },
    });
  });

  it("names an old member a prepared check holds beside its version 3 members", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: {
        check: {
          createPreparedCheck: () => ({
            outcome: "ok",
            value: { prepareFile: () => ({}), createFileCheck: () => ({}), readHits: () => [] },
          }),
        },
      },
    });

    const preparation = await prepareWalkerPieces({
      selected: [
        { modulePath: FIRST_MODULE, binding: { ...FIRST_BINDING, edition: firstEdition.value } },
      ],
      repository: { ...REPOSITORY, files: [] },
      mapBindingsToConventions: () => ({}),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });

    expect(preparation).toEqual({
      outcome: "failed",
      error: {
        kind: "pieces-on-old-names",
        pieces: [
          { pieceRoot: PIECE_ROOT, renamed: [{ old: "prepareFile", current: "createFileCheck" }] },
        ],
      },
    });
  });

  it("names the old members of a prepared check that a renamed createPreparedCheck returns", async () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: {
        check: {
          createPreparedCheck: () => ({
            outcome: "ok",
            value: { prepareFile: () => ({}), finish: () => ({}) },
          }),
        },
      },
    });

    const preparation = await prepareWalkerPieces({
      selected: [
        { modulePath: FIRST_MODULE, binding: { ...FIRST_BINDING, edition: firstEdition.value } },
      ],
      repository: { ...REPOSITORY, files: [] },
      mapBindingsToConventions: () => ({}),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });

    expect(preparation).toEqual({
      outcome: "failed",
      error: {
        kind: "pieces-on-old-names",
        pieces: [
          {
            pieceRoot: PIECE_ROOT,
            renamed: [
              { old: "prepareFile", current: "createFileCheck" },
              { old: "finish", current: "readHits" },
            ],
          },
        ],
      },
    });
  });

  it("reports a piece that refuses its own settings in that piece's words", async () => {
    const paths = everyOk({
      entries: [ALPHA, BETA] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const createPreparedCheck = vi
      .fn<WholeRunWalkerPiece["createPreparedCheck"]>()
      .mockReturnValue({
        outcome: "failed",
        error: { kind: "piece-invalid", pieceRoot: PIECE_ROOT, detail: "the banned list is empty" },
      });
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { check: { createPreparedCheck } },
    });

    const preparation = await prepareWalkerPieces({
      selected: [
        { modulePath: FIRST_MODULE, binding: { ...FIRST_BINDING, edition: firstEdition.value } },
      ],
      repository: { ...REPOSITORY, files: paths.value },
      mapBindingsToConventions: () => ({}),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });

    expect(preparation).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: PIECE_ROOT,
        detail: { kind: "piece-text", text: "the banned list is empty" },
      },
    });
  });

  it("attributes a thrown piece preparation to that piece", async () => {
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const beta = createRepoPath(BETA);
    assert(beta.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { check: { createPreparedCheck: () => assert.fail("preparation failed") } },
    });

    const preparation = await prepareWalkerPieces({
      selected: [
        { modulePath: FIRST_MODULE, binding: { ...FIRST_BINDING, edition: firstEdition.value } },
      ],
      repository: { ...REPOSITORY, files: [alpha.value, beta.value] },
      mapBindingsToConventions: () => ({}),
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: { load },
    });

    expect(preparation).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: PIECE_ROOT,
        detail: { kind: "piece-text", text: "preparation failed" },
      },
    });
  });

  it("hands each piece what its layers function gives for its bindings", async () => {
    const domainFolder = createRepoPath("src/domain");
    assert(domainFolder.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(loadedParsePort.outcome === "ok");
    const layers: readonly Layer[] = [
      { name: "domain", role: "domain", folders: [domainFolder.value], reaches: [] },
    ];
    const binding: CheckBinding = { ...FIRST_BINDING, edition: firstEdition.value };
    const createPreparedCheck = vi
      .fn<WholeRunWalkerPiece["createPreparedCheck"]>()
      .mockReturnValue({ outcome: "ok", value: preparedCheck() });
    const mapBindingsToConventions = vi.fn<MapBindingsToConventions>().mockReturnValue({ layers });
    const repository = { ...REPOSITORY, files: [] };

    const preparation = await prepareWalkerPieces({
      selected: [{ modulePath: FIRST_MODULE, binding }],
      repository,
      mapBindingsToConventions,
      syntaxApi: loadedParsePort.value.syntaxApi,
      modules: {
        load: vi
          .fn<ModuleLoaderPort["load"]>()
          .mockResolvedValue({ outcome: "ok", value: { check: { createPreparedCheck } } }),
      },
    });

    expect(preparation.outcome).toBe("ok");
    expect(mapBindingsToConventions).toHaveBeenCalledExactlyOnceWith({ bindings: [binding] });
    expect(createPreparedCheck).toHaveBeenCalledExactlyOnceWith({
      layers,
      bindings: [binding],
      repository: { ...REPOSITORY, files: [] },
      syntaxApi: loadedParsePort.value.syntaxApi,
    });
  });
});

describe("createConventionsByReaders", () => {
  it("gives the declared layers and the excluded files for bindings that read layers, and nothing they do not read", () => {
    const domainFolder = createRepoPath("src/domain");
    assert(domainFolder.outcome === "ok");
    const proof = createRepoPath("delivery/proof.ts");
    assert(proof.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const layers: readonly Layer[] = [
      { name: "domain", role: "domain", folders: [domainFolder.value], reaches: [] },
    ];
    const mapBindingsToConventions = createConventionsByReaders({
      layers,
      uncheckedFiles: [proof.value],
      generated: [{ files: ["src/generated/**"], outsideParty: "openapi" }],
      fixtures: [{ folders: ["."], names: ["fixtures"] }],
    });

    const pieceConventions = mapBindingsToConventions({
      bindings: [{ ...FIRST_BINDING, conventions: ["layers"], edition: firstEdition.value }],
    });

    expect(pieceConventions).toEqual({ layers, uncheckedFiles: [proof.value] });
  });

  it("gives the declared generated files for bindings that read them", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const generated = [{ files: ["src/generated/**"], outsideParty: "openapi" }];
    const mapBindingsToConventions = createConventionsByReaders({
      layers: [],
      uncheckedFiles: [],
      generated,
      fixtures: [{ folders: ["."], names: ["fixtures"] }],
    });

    const pieceConventions = mapBindingsToConventions({
      bindings: [
        { ...FIRST_BINDING, edition: firstEdition.value },
        { ...SECOND_BINDING, conventions: ["generated"], edition: firstEdition.value },
      ],
    });

    expect(pieceConventions).toEqual({ generated, uncheckedFiles: [] });
  });

  it("gives only the files no engine checks for bindings that read no convention", () => {
    const proof = createRepoPath("delivery/proof.ts");
    assert(proof.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const mapBindingsToConventions = createConventionsByReaders({
      layers: [],
      uncheckedFiles: [proof.value],
      generated: [{ files: ["src/generated/**"], outsideParty: "openapi" }],
      fixtures: [{ folders: ["."], names: ["fixtures"] }],
    });

    const pieceConventions = mapBindingsToConventions({
      bindings: [{ ...FIRST_BINDING, edition: firstEdition.value }],
    });

    expect(pieceConventions).toEqual({ uncheckedFiles: [proof.value] });
  });

  it("gives the declared fixture folders and the files no engine checks for bindings that read fixtures", () => {
    const orderFixture = createRepoPath("src/basket/fixtures/order.ts");
    assert(orderFixture.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const mapBindingsToConventions = createConventionsByReaders({
      layers: [],
      uncheckedFiles: [orderFixture.value],
      generated: [{ files: ["src/generated/**"], outsideParty: "openapi" }],
      fixtures: [{ folders: ["."], names: ["testdata"] }],
    });

    const pieceConventions = mapBindingsToConventions({
      bindings: [{ ...FIRST_BINDING, conventions: ["fixtures"], edition: firstEdition.value }],
    });

    expect(pieceConventions).toEqual({
      fixtures: [{ folders: ["."], names: ["testdata"] }],
      uncheckedFiles: [orderFixture.value],
    });
  });
});

describe("mapPieceToRoot", () => {
  it("is the piece root of the piece's first binding", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const piece = {
      modulePath: FIRST_MODULE,
      bindings: [{ ...FIRST_BINDING, pieceRoot: "/team/no-let", edition: firstEdition.value }],
      check: { createFileCheck: vi.fn(), readHits: vi.fn() },
    };

    const pieceRoot = mapPieceToRoot(piece);

    expect(pieceRoot).toBe("/team/no-let");
  });

  it("is the module path of a piece with no binding", () => {
    const piece = {
      modulePath: FIRST_MODULE,
      bindings: [],
      check: { createFileCheck: vi.fn(), readHits: vi.fn() },
    };

    const pieceRoot = mapPieceToRoot(piece);

    expect(pieceRoot).toBe(FIRST_MODULE);
  });
});
