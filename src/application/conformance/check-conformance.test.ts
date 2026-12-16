import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { createEdition } from "../../domain/rule-set/create-edition.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import type { NamedConformancePort } from "../ports/engine/engine-port.ts";
import type { PathPort } from "../ports/host/path-port.ts";
import type { LoadFailureDetail } from "../ports/report/load-failure-detail.ts";
import type {
  NamedCheckExamples,
  NamedCheckExamplesRepository,
} from "../ports/rule-set/named-check-examples.ts";
import type { SettingsSources } from "../ports/settings-sources.ts";
import { runCheckConformance, readCheckUnderTest } from "./check-conformance.ts";

const INSTALL_AND_ACME_ROOTS = ["/install", "/repo/tools/acme"] as const;

describe("readCheckUnderTest", () => {
  it("rejects an invalid address before opening a declaration", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const examples: NamedCheckExamplesRepository = {
      read: vi.fn<NamedCheckExamplesRepository["read"]>(),
    };

    const checkUnderTest = readCheckUnderTest({
      ruleSet: "hone",
      check: "../example#sample",
      engine: "walker",
      installRoot: installRoot.value,
      path: { resolve: vi.fn() },
      examples,
      terms: vi.fn<SettingsSources["terms"]>(),
      loadFailureDetail: vi.fn<LoadFailureDetail>(),
    });

    expect(checkUnderTest).toEqual({
      outcome: "failed",
      error: { kind: "address-invalid", detail: "../example#sample" },
    });
    expect(examples.read).not.toHaveBeenCalled();
  });

  it("reports an absent named check separately from a malformed address", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const examples: NamedCheckExamplesRepository = {
      read: vi.fn<NamedCheckExamplesRepository["read"]>().mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "piece-missing", address: "example#absent", mechanism: "walker" },
      }),
    };
    const loadFailureDetail = vi
      .fn<LoadFailureDetail>()
      .mockReturnValueOnce("example#absent has no walker piece");

    const checkUnderTest = readCheckUnderTest({
      ruleSet: "hone",
      check: "example#absent",
      engine: "walker",
      installRoot: installRoot.value,
      path: { resolve: vi.fn() },
      examples,
      terms: vi.fn<SettingsSources["terms"]>(),
      loadFailureDetail,
    });

    expect(checkUnderTest).toEqual({
      outcome: "failed",
      error: { kind: "check-missing", detail: "example#absent has no walker piece" },
    });
  });

  it("returns a check's binding with its examples", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const edition = firstEdition.value;
    const firstFile = createRepoPath("src/first.ts");
    assert(firstFile.outcome === "ok");
    const example = { ...FIRST_EXAMPLE, fileName: firstFile.value };
    const examples = createExamplesRepository({
      example,
      editions: { declared: [edition], default: edition, latest: edition },
    });

    const request = {
      ruleSet: "hone",
      check: "example#sample",
      engine: "walker",
      installRoot: installRoot.value,
      path: { resolve: vi.fn() },
      examples,
      terms: vi.fn<SettingsSources["terms"]>(),
      loadFailureDetail: vi.fn<LoadFailureDetail>(),
    } as const;

    const checked = readCheckUnderTest(request);

    expect(checked).toEqual({
      outcome: "ok",
      value: {
        ruleSet: "hone",
        check: "example#sample",
        engine: "walker",
        binding: {
          address: "example#sample",
          ruleSet: "hone",
          engine: "walker",
          anchor: { kind: "file" },
          pieceRoot: "/install/piece",
          settings: {},
          forms: {},
          checkSettings: {},
          edition: "1",
        },
        examples: [
          { name: "first edition", file: "src/first.ts", source: "const first = 1;", edition: "1" },
        ],
      },
    });
  });
});
const PIECE = {
  anchor: { kind: "file" },
  pieceRoot: "/install/piece",
  exceptions: "allowed",
  settings: {},
  forms: {},
  conventions: [],
  vocabulary: [],
  declarations: {},
} satisfies Omit<NamedCheckExamples["piece"], "editions">;

const VOCABULARY_PIECE = { ...PIECE, vocabulary: ["nameEndings"] } as const;

const FIRST_EXAMPLE = {
  name: "first edition",
  source: "const first = 1;",
  expectedLines: [],
} satisfies Omit<NamedCheckExamples["examples"][number], "fileName">;

const createExamplesRepository = (request: {
  readonly example: NamedCheckExamples["examples"][number];
  readonly editions: NamedCheckExamples["piece"]["editions"];
}): NamedCheckExamplesRepository => ({
  read: vi.fn<NamedCheckExamplesRepository["read"]>().mockReturnValueOnce({
    outcome: "ok",
    value: {
      piece: { ...PIECE, editions: request.editions },
      examples: [request.example],
    },
  }),
});

const createEnginePort = (
  runner: Parameters<NamedConformancePort["conform"]>[0]["runner"],
): NamedConformancePort => ({
  load: () => Promise.resolve({ outcome: "ok", value: runner }),
  conform: vi.fn<NamedConformancePort["conform"]>().mockResolvedValue({ outcome: "ok", value: [] }),
});

describe("readCheckUnderTest on a team's rule set", () => {
  it("reads the team's examples from its resolved root", () => {
    const roots = everyOk({ entries: INSTALL_AND_ACME_ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [installRoot, acme] = roots.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const edition = firstEdition.value;
    const firstFile = createRepoPath("src/first.ts");
    assert(firstFile.outcome === "ok");
    const example = { ...FIRST_EXAMPLE, fileName: firstFile.value };
    const examples = createExamplesRepository({
      example,
      editions: { declared: [edition], default: edition, latest: edition },
    });
    const resolve = vi
      .fn<PathPort["resolve"]>()
      .mockReturnValueOnce({ outcome: "ok", value: acme });

    readCheckUnderTest({
      ruleSet: { name: "acme", root: "tools/acme" },
      check: "scratch-file#scratch-files",
      engine: "walker",
      installRoot: installRoot,
      path: { resolve },
      examples,
      terms: vi.fn<SettingsSources["terms"]>(),
      loadFailureDetail: vi.fn<LoadFailureDetail>(),
    });

    expect(resolve).toHaveBeenCalledExactlyOnceWith({ path: "tools/acme" });
    expect(examples.read).toHaveBeenCalledExactlyOnceWith({
      installRoot: "/install",
      ruleSetRoot: "/repo/tools/acme",
      check: "scratch-file#scratch-files",
      engine: "walker",
    });
  });

  it.each([
    {
      name: "hone",
      detail:
        "hone is not a team rule set name: use lower-case letters, digits and hyphens, and not hone",
    },
    {
      name: "Acme",
      detail:
        "Acme is not a team rule set name: use lower-case letters, digits and hyphens, and not hone",
    },
  ])("refuses $name as a team rule set name", ({ name, detail }) => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const examples: NamedCheckExamplesRepository = {
      read: vi.fn<NamedCheckExamplesRepository["read"]>(),
    };

    const checkUnderTest = readCheckUnderTest({
      ruleSet: { name, root: "tools/acme" },
      check: "scratch-file#scratch-files",
      engine: "walker",
      installRoot: installRoot.value,
      path: { resolve: vi.fn() },
      examples,
      terms: vi.fn<SettingsSources["terms"]>(),
      loadFailureDetail: vi.fn<LoadFailureDetail>(),
    });

    expect(checkUnderTest).toEqual({
      outcome: "failed",
      error: { kind: "rule-set-invalid", detail },
    });
    expect(examples.read).not.toHaveBeenCalled();
  });

  it.each([
    {
      root: "../elsewhere",
      detail: "the root ../elsewhere of rule set acme is not a path inside the repository",
    },
    {
      root: "/abs/acme",
      detail: "the root /abs/acme of rule set acme is not a path inside the repository",
    },
  ])("refuses the root $root outside the repository before resolving it", ({ root, detail }) => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const resolve = vi.fn<PathPort["resolve"]>();

    const checkUnderTest = readCheckUnderTest({
      ruleSet: { name: "acme", root },
      check: "scratch-file#scratch-files",
      engine: "walker",
      installRoot: installRoot.value,
      path: { resolve },
      examples: { read: vi.fn<NamedCheckExamplesRepository["read"]>() },
      terms: vi.fn<SettingsSources["terms"]>(),
      loadFailureDetail: vi.fn<LoadFailureDetail>(),
    });

    expect(checkUnderTest).toEqual({
      outcome: "failed",
      error: { kind: "rule-set-invalid", detail },
    });
    expect(resolve).not.toHaveBeenCalled();
  });

  it("refuses a root that does not resolve", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");

    const checkUnderTest = readCheckUnderTest({
      ruleSet: { name: "acme", root: "tools/acme" },
      check: "scratch-file#scratch-files",
      engine: "walker",
      installRoot: installRoot.value,
      path: {
        resolve: vi.fn<PathPort["resolve"]>().mockReturnValueOnce({
          outcome: "failed",
          error: { kind: "working-directory-unusable", path: "tools/acme" },
        }),
      },
      examples: { read: vi.fn<NamedCheckExamplesRepository["read"]>() },
      terms: vi.fn<SettingsSources["terms"]>(),
      loadFailureDetail: vi.fn<LoadFailureDetail>(),
    });

    expect(checkUnderTest).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        detail:
          "the root tools/acme of rule set acme does not resolve, because the working directory cannot be used",
      },
    });
  });
});

describe("readCheckUnderTest binding", () => {
  it("carries a team rule set's identity into the binding, reading no terms for a check without vocabulary", () => {
    const roots = everyOk({ entries: INSTALL_AND_ACME_ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [installRoot, acme] = roots.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const one = firstEdition.value;
    const examples: NamedCheckExamplesRepository = {
      read: vi.fn<NamedCheckExamplesRepository["read"]>().mockReturnValueOnce({
        outcome: "ok",
        value: {
          piece: { ...PIECE, editions: { declared: [one], default: one, latest: one } },
          examples: [],
        },
      }),
    };
    const terms = vi.fn<SettingsSources["terms"]>();

    const checked = readCheckUnderTest({
      ruleSet: { name: "acme", root: "tools/acme" },
      check: "scratch-file#scratch-files",
      engine: "walker",
      installRoot,
      path: {
        resolve: vi.fn<PathPort["resolve"]>().mockReturnValueOnce({ outcome: "ok", value: acme }),
      },
      examples,
      terms,
      loadFailureDetail: vi.fn<LoadFailureDetail>(),
    });

    expect(terms).not.toHaveBeenCalled();
    expect(checked).toEqual({
      outcome: "ok",
      value: {
        ruleSet: { name: "acme", root: "tools/acme" },
        check: "scratch-file#scratch-files",
        engine: "walker",
        binding: {
          address: "scratch-file#scratch-files",
          ruleSet: { name: "acme" },
          engine: "walker",
          anchor: { kind: "file" },
          pieceRoot: "/install/piece",
          settings: {},
          forms: {},
          checkSettings: {},
          edition: "1",
        },
        examples: [],
      },
    });
  });

  it("binds a check that reads the vocabulary to the name endings Hone's terms declare", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const one = firstEdition.value;
    const editions = { declared: [one], default: one, latest: one };
    const examples: NamedCheckExamplesRepository = {
      read: vi.fn<NamedCheckExamplesRepository["read"]>().mockReturnValueOnce({
        outcome: "ok",
        value: { piece: { ...VOCABULARY_PIECE, editions }, examples: [] },
      }),
    };
    const terms = vi.fn<SettingsSources["terms"]>().mockReturnValueOnce({
      outcome: "ok",
      value: [{ kind: "name-ending", word: "Of", name: "of" }],
    });

    const checked = readCheckUnderTest({
      ruleSet: "hone",
      check: "name-off-the-vocabulary#name-ending",
      engine: "eslint",
      installRoot: installRoot.value,
      path: { resolve: vi.fn() },
      examples,
      terms,
      loadFailureDetail: vi.fn<LoadFailureDetail>(),
    });

    expect(terms).toHaveBeenCalledExactlyOnceWith({ ruleSetRoot: "/install" });
    expect(checked).toEqual({
      outcome: "ok",
      value: {
        ruleSet: "hone",
        check: "name-off-the-vocabulary#name-ending",
        engine: "eslint",
        binding: {
          address: "name-off-the-vocabulary#name-ending",
          ruleSet: "hone",
          engine: "eslint",
          anchor: { kind: "file" },
          pieceRoot: "/install/piece",
          settings: {},
          forms: {},
          vocabulary: { nameEndings: [{ word: "Of", notEndingIn: [] }] },
          checkSettings: {},
          edition: "1",
          checkOptions: { kind: "name-endings", endings: [{ word: "Of", notEndingIn: [] }] },
        },
        examples: [],
      },
    });
  });

  it("reads a team check's vocabulary from Hone's terms, then the team's", () => {
    const roots = everyOk({ entries: INSTALL_AND_ACME_ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [installRoot, acme] = roots.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const one = firstEdition.value;
    const editions = { declared: [one], default: one, latest: one };
    const read = vi.fn<NamedCheckExamplesRepository["read"]>().mockReturnValueOnce({
      outcome: "ok",
      value: { piece: { ...VOCABULARY_PIECE, editions }, examples: [] },
    });
    const of = { kind: "name-ending", word: "Of", name: "of" } as const;
    const at = { kind: "name-ending", word: "At", name: "at" } as const;
    const terms = vi
      .fn<SettingsSources["terms"]>()
      .mockReturnValueOnce({ outcome: "ok", value: [of] })
      .mockReturnValueOnce({ outcome: "ok", value: [at] });

    const checked = readCheckUnderTest({
      ruleSet: { name: "acme", root: "tools/acme" },
      check: "scratch-file#scratch-files",
      engine: "walker",
      installRoot,
      path: {
        resolve: vi.fn<PathPort["resolve"]>().mockReturnValueOnce({ outcome: "ok", value: acme }),
      },
      examples: { read },
      terms,
      loadFailureDetail: vi.fn<LoadFailureDetail>(),
    });

    expect(terms).toHaveBeenNthCalledWith(1, { ruleSetRoot: "/install" });
    expect(terms).toHaveBeenNthCalledWith(2, { ruleSetRoot: "/repo/tools/acme" });
    expect(checked).toEqual({
      outcome: "ok",
      value: {
        ruleSet: { name: "acme", root: "tools/acme" },
        check: "scratch-file#scratch-files",
        engine: "walker",
        binding: {
          address: "scratch-file#scratch-files",
          ruleSet: { name: "acme" },
          engine: "walker",
          anchor: { kind: "file" },
          pieceRoot: "/install/piece",
          settings: {},
          forms: {},
          vocabulary: {
            nameEndings: [
              { word: "Of", notEndingIn: [] },
              { word: "At", notEndingIn: [] },
            ],
          },
          checkSettings: {},
          edition: "1",
        },
        examples: [],
      },
    });
  });

  it("reports terms that cannot be read as a rule set that cannot load", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const one = firstEdition.value;
    const editions = { declared: [one], default: one, latest: one };
    const examples: NamedCheckExamplesRepository = {
      read: vi.fn<NamedCheckExamplesRepository["read"]>().mockReturnValueOnce({
        outcome: "ok",
        value: { piece: { ...VOCABULARY_PIECE, editions }, examples: [] },
      }),
    };
    const terms = vi.fn<SettingsSources["terms"]>().mockReturnValueOnce({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/install/rules/typescript/vocabulary/of.json",
        detail: "word is missing",
      },
    });
    const loadFailureDetail = vi
      .fn<LoadFailureDetail>()
      .mockReturnValueOnce("of.json is malformed: word is missing");

    const checked = readCheckUnderTest({
      ruleSet: "hone",
      check: "name-off-the-vocabulary#name-ending",
      engine: "eslint",
      installRoot: installRoot.value,
      path: { resolve: vi.fn() },
      examples,
      terms,
      loadFailureDetail,
    });

    expect(loadFailureDetail).toHaveBeenCalledExactlyOnceWith({
      failure: {
        kind: "file-malformed",
        path: "/install/rules/typescript/vocabulary/of.json",
        detail: "word is missing",
      },
    });
    expect(checked).toEqual({
      outcome: "failed",
      error: { kind: "rule-set-unloadable", detail: "of.json is malformed: word is missing" },
    });
  });
});

describe("runCheckConformance", () => {
  it("passes the coverage for the edition of a skipped-test example", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const [first, second] = editions.value;
    const firstFile = createRepoPath("src/first.ts");
    assert(firstFile.outcome === "ok");
    const example = { ...FIRST_EXAMPLE, fileName: firstFile.value, edition: second };
    const runner = { conform: vi.fn() };
    const enginePort = createEnginePort(runner);
    const examples = createExamplesRepository({
      example,
      editions: { declared: [first, second], default: first, latest: second },
    });

    await runCheckConformance({
      ruleSet: "hone",
      check: "test-switched-off#skipped-tests",
      engine: "eslint",
      installRoot: installRoot.value,
      moduleExtension: ".ts",
      modules: { load: vi.fn() },
      path: { join: vi.fn(), resolve: vi.fn() },
      examples,
      terms: vi.fn<SettingsSources["terms"]>(),
      enginePort,
      loadFailureDetail: vi.fn<LoadFailureDetail>(),
    });

    expect(enginePort.conform).toHaveBeenCalledExactlyOnceWith({
      binding: {
        address: "test-switched-off#skipped-tests",
        ruleSet: "hone",
        engine: "eslint",
        anchor: { kind: "file" },
        pieceRoot: "/install/piece",
        settings: {},
        forms: {},
        checkSettings: {},
        edition: "2",
        checkOptions: { kind: "skipped-tests", coverage: "including-conditional-and-todo" },
      },
      cases: [example],
      runner,
    });
  });

  it("runs a team's examples as a binding of the team's rule set", async () => {
    const roots = everyOk({ entries: INSTALL_AND_ACME_ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [installRoot, acme] = roots.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const edition = firstEdition.value;
    const firstFile = createRepoPath("src/first.ts");
    assert(firstFile.outcome === "ok");
    const example = { ...FIRST_EXAMPLE, fileName: firstFile.value };
    const runner = { conform: vi.fn() };
    const enginePort = createEnginePort(runner);
    const examples = createExamplesRepository({
      example,
      editions: { declared: [edition], default: edition, latest: edition },
    });

    await runCheckConformance({
      ruleSet: { name: "acme", root: "tools/acme" },
      check: "scratch-file#scratch-files",
      engine: "walker",
      installRoot: installRoot,
      moduleExtension: ".ts",
      modules: { load: vi.fn() },
      path: {
        join: vi.fn(),
        resolve: vi.fn<PathPort["resolve"]>().mockReturnValueOnce({ outcome: "ok", value: acme }),
      },
      examples,
      terms: vi.fn<SettingsSources["terms"]>(),
      enginePort,
      loadFailureDetail: vi.fn<LoadFailureDetail>(),
    });

    expect(enginePort.conform).toHaveBeenCalledExactlyOnceWith({
      binding: {
        address: "scratch-file#scratch-files",
        ruleSet: { name: "acme" },
        engine: "walker",
        anchor: { kind: "file" },
        pieceRoot: "/install/piece",
        settings: {},
        forms: {},
        checkSettings: {},
        edition: "1",
      },
      cases: [example],
      runner,
    });
  });
});
