import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { createEdition } from "../../domain/rule-set/create-edition.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import type { NamedConformancePort } from "../ports/engine/engine-port.ts";
import type { PathPort } from "../ports/host/path-port.ts";
import type {
  NamedCheckExamples,
  NamedCheckExamplesRepository,
} from "../ports/rule-set/named-check-examples.ts";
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
    });

    expect(checkUnderTest).toEqual({
      outcome: "failed",
      error: { kind: "address-invalid", check: "../example#sample" },
    });
    expect(examples.read).not.toHaveBeenCalled();
  });

  it("reports an absent named check separately from a malformed address", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const examples: NamedCheckExamplesRepository = {
      read: vi.fn<NamedCheckExamplesRepository["read"]>().mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "check-missing", address: "example#absent", engine: "walker" },
      }),
    };

    const checkUnderTest = readCheckUnderTest({
      ruleSet: "hone",
      check: "example#absent",
      engine: "walker",
      installRoot: installRoot.value,
      path: { resolve: vi.fn() },
      examples,
    });

    expect(checkUnderTest).toEqual({
      outcome: "failed",
      error: {
        kind: "check-missing",
        failure: { kind: "check-missing", address: "example#absent", engine: "walker" },
      },
    });
  });

  it("reports examples it could not read as an unloadable rule set", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const examples: NamedCheckExamplesRepository = {
      read: vi.fn<NamedCheckExamplesRepository["read"]>().mockReturnValueOnce({
        outcome: "failed",
        error: {
          kind: "file-unreadable",
          path: "/install/rules/typescript/example.examples.json",
          detail: "ENOENT",
        },
      }),
    };

    const checkUnderTest = readCheckUnderTest({
      ruleSet: "hone",
      check: "example#sample",
      engine: "walker",
      installRoot: installRoot.value,
      path: { resolve: vi.fn() },
      examples,
    });

    expect(checkUnderTest).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-unloadable",
        failure: {
          kind: "file-unreadable",
          path: "/install/rules/typescript/example.examples.json",
          detail: "ENOENT",
        },
      },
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
          settingValues: {},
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
  declarations: {},
} satisfies Omit<NamedCheckExamples["piece"], "editions">;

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
    });

    expect(resolve).toHaveBeenCalledExactlyOnceWith({ path: "tools/acme" });
    expect(examples.read).toHaveBeenCalledExactlyOnceWith({
      installRoot: "/install",
      ruleSetRoot: "/repo/tools/acme",
      check: { symptom: "scratch-file", check: "scratch-files" },
      engine: "walker",
    });
  });

  it.each([{ name: "hone" }, { name: "hone-react" }, { name: "Acme" }])(
    "refuses $name as a team rule set name",
    ({ name }) => {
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
      });

      expect(checkUnderTest).toEqual({
        outcome: "failed",
        error: { kind: "rule-set-invalid", fault: { kind: "name-refused", name } },
      });
      expect(examples.read).not.toHaveBeenCalled();
    },
  );

  it.each([{ root: "../elsewhere" }, { root: "/abs/acme" }])(
    "refuses the root $root outside the repository before resolving it",
    ({ root }) => {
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
      });

      expect(checkUnderTest).toEqual({
        outcome: "failed",
        error: {
          kind: "rule-set-invalid",
          fault: { kind: "root-outside-repository", name: "acme", root },
        },
      });
      expect(resolve).not.toHaveBeenCalled();
    },
  );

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
    });

    expect(checkUnderTest).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        fault: { kind: "root-unresolved", name: "acme", root: "tools/acme" },
      },
    });
  });
});

describe("readCheckUnderTest binding", () => {
  it("carries a team rule set's identity into the binding", () => {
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
          piece: {
            anchor: { kind: "file" },
            pieceRoot: "/install/piece",
            exceptions: "allowed",
            settings: {},
            forms: {},
            conventions: [],
            declarations: {},
            editions: { declared: [one], default: one, latest: one },
          },
          examples: [],
        },
      }),
    };
    const request = {
      ruleSet: { name: "acme", root: "tools/acme" },
      check: "scratch-file#scratch-files",
      engine: "walker",
      installRoot: installRoot,
      path: {
        resolve: vi.fn<PathPort["resolve"]>().mockReturnValueOnce({ outcome: "ok", value: acme }),
      },
      examples,
    } as const;

    const checked = readCheckUnderTest(request);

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
          settingValues: {},
          edition: "1",
        },
        examples: [],
      },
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
      enginePort,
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
        settingValues: {},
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
      enginePort,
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
        settingValues: {},
        edition: "1",
      },
      cases: [example],
      runner,
    });
  });
});

describe("runCheckConformance's problems", () => {
  it("hands back the engine's load failure as data", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const conform = vi.fn<NamedConformancePort["conform"]>();

    const conformance = await runCheckConformance({
      ruleSet: "hone",
      check: "scratch-file#scratch-files",
      engine: "eslint",
      installRoot: installRoot.value,
      moduleExtension: ".ts",
      modules: { load: vi.fn() },
      path: { join: vi.fn(), resolve: vi.fn() },
      examples: {
        read: vi.fn<NamedCheckExamplesRepository["read"]>().mockReturnValueOnce({
          outcome: "ok",
          value: {
            piece: {
              ...PIECE,
              editions: {
                declared: [edition.value],
                default: edition.value,
                latest: edition.value,
              },
            },
            examples: [],
          },
        }),
      },
      enginePort: {
        load: vi.fn<NamedConformancePort["load"]>().mockResolvedValueOnce({
          outcome: "failed",
          error: {
            kind: "engine-failed",
            engine: "eslint",
            failures: [{ kind: "pieces-on-old-entry", pieceRoots: ["/install/piece"] }],
          },
        }),
        conform,
      },
    });

    expect(conformance).toEqual({
      outcome: "failed",
      error: {
        kind: "runner-unloadable",
        failure: {
          kind: "engine-failed",
          engine: "eslint",
          failures: [{ kind: "pieces-on-old-entry", pieceRoots: ["/install/piece"] }],
        },
      },
    });
    expect(conform).not.toHaveBeenCalled();
  });

  it("names the engine whose runner refused the examples", async () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const fileName = createRepoPath("src/first.ts");
    assert(fileName.outcome === "ok");

    const conformance = await runCheckConformance({
      ruleSet: "hone",
      check: "scratch-file#scratch-files",
      engine: "walker",
      installRoot: installRoot.value,
      moduleExtension: ".ts",
      modules: { load: vi.fn() },
      path: { join: vi.fn(), resolve: vi.fn() },
      examples: {
        read: vi.fn<NamedCheckExamplesRepository["read"]>().mockReturnValueOnce({
          outcome: "ok",
          value: {
            piece: {
              ...PIECE,
              editions: {
                declared: [edition.value],
                default: edition.value,
                latest: edition.value,
              },
            },
            examples: [{ ...FIRST_EXAMPLE, fileName: fileName.value }],
          },
        }),
      },
      enginePort: {
        load: vi.fn<NamedConformancePort["load"]>().mockResolvedValueOnce({
          outcome: "ok",
          value: { conform: vi.fn() },
        }),
        conform: vi.fn<NamedConformancePort["conform"]>().mockResolvedValueOnce({
          outcome: "failed",
          error: [{ kind: "pieces-on-old-entry", pieceRoots: ["/install/piece"] }],
        }),
      },
    });

    expect(conformance).toEqual({
      outcome: "failed",
      error: {
        kind: "runner-refused",
        engine: "walker",
        failures: [{ kind: "pieces-on-old-entry", pieceRoots: ["/install/piece"] }],
      },
    });
  });
});
