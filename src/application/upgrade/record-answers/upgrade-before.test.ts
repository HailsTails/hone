import { assert, describe, expect, it, vi } from "vitest";

import type {
  AuthorisedLocationKind,
  Check,
  Symptom,
  SymptomCatalogue,
  UnboundRecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type { LoadFailure } from "../../../domain/report/load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { clauseIdOf } from "../../../domain/rule-set/clause-id-of.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import { disciplineIdOf } from "../../../domain/rule-set/discipline-id-of.ts";
import type { Edition } from "../../../domain/rule-set/edition-types.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { ConsumerSelectionFile } from "../../../domain/settings/selection/selection-file.ts";
import type { SelectionReading } from "../../../domain/settings/selection/selection.ts";
import type { LoadedEngine, NamedEnginePort } from "../../ports/engine/engine-port.ts";
import type { SelectionRepository } from "../../ports/selection/selection-repository.ts";
import type { VersionOneProjectionInspection } from "../../ports/upgrade/version-one-projection-port.ts";
import { createUpgradeBefore } from "./upgrade-before.ts";

const REPO = "/repo";
const INSTALL = "/install";
const SELECTION: ConsumerSelectionFile = {
  version: 1,
  ruleSets: [],
  clauses: [],
  exclude: [],
  eslintConfigRoots: [],
  fileExceptionWhyChains: "optional",
  reportOutput: "full",
  assessment: { forfeiture: "this-run" },
  clauseSettings: [],
  checkEditions: "pinned",
};
const ABSENT: LoadFailure = { kind: "selection-absent", repo: REPO };

const CLAUSE = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-15"),
  clause: clauseIdOf("loops"),
};

const LOOP_KEYWORD: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "loop-keyword",
  title: "Loop keyword",
  seen: "A loop.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const LOOP: Check = {
  name: "loops",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/loops.md",
  clause: CLAUSE,
  engines: [{ name: "eslint" }],
  forms: [],
  findingSpecifics: [],
};

const DEBT: UnboundRecordKind = {
  name: "debt",
  title: "Debt",
  phrase: "debt",
  todaysFormat: "file-carve-out",
};

const AUTHORISED: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const CATALOGUE: SymptomCatalogue = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [DEBT, AUTHORISED],
  symptoms: [LOOP_KEYWORD],
  clauses: [{ clause: CLAUSE, sight: { kind: "one-symptom", symptom: LOOP.symptom } }],
  checks: [LOOP],
  namedBans: [],
};

const createPiece = (edition: Edition) =>
  ({
    exceptions: "allowed",
    anchor: { kind: "file" },
    pieceRoot: "/install/eslint/loop-keyword/loops",
    settings: {},
    declarations: {},
    forms: {},
    editions: { declared: [edition], default: edition, latest: edition },
  }) as const;

const ESLINT_MEASURED = {
  report: {
    mechanism: "eslint",
    coverableKinds: [],
    hits: [],
    measured: [],
    nativeExceptions: [],
    projection: "current",
    coverage: { kind: "scoped", candidateFiles: [], inapplicable: [] },
    comparedOutputs: [],
    slices: [],
    nestedConfigurations: [],
    unprojectedFolders: [],
    misnamedRuleIds: [],
  },
  unappliedSlices: [],
} as const;

const createEslintSelection = (edition: Edition): SelectionReading => ({
  selection: {
    selected: [{ address: CLAUSE, mechanism: "eslint", exceptions: "allowed" }],
    uncovered: [],
    notAdopted: [],
    notRun: [],
    editions: [],
  },
  bindings: [
    {
      mechanism: "eslint",
      clause: {
        address: CLAUSE,
        anchor: { kind: "file" },
        pieceRoot: "/install/eslint/loop-keyword/loops",
        settings: {},
        clauseSettings: {},
        edition,
      },
    },
  ],
  clauseRoots: [],
  excluded: [],
  eslintConfigRoots: [],
  fileExceptionWhyChains: "optional",
});

const SOURCES = {
  settingsFile: vi.fn(),
  ruleSetRoot: vi.fn().mockReturnValue({ outcome: "ok", value: INSTALL }),
  catalogue: vi.fn().mockReturnValue({
    outcome: "ok",
    value: { held: "catalogue", catalogue: CATALOGUE },
  }),
};

const INSPECTED = {
  ruleIds: new Map([["CD-15#loops", "hone/no-loops"]]),
} satisfies Omit<VersionOneProjectionInspection, "files">;

const PROJECTION = "disciplines.eslint.mjs";

const PACKAGE_A = "packages/a/disciplines.eslint.mjs";

const VERSION_ONE_TEXT =
  'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-2/cd2/cd2.eslint-plugin.js";\n';

const VERSION_TWO_TEXT = 'import piece0 from "@hailstails/hone/reused-rules/eslint";\n';

const createUpgradeInputs = (request: {
  readonly read: SelectionRepository["read"];
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly projectionFile: RepoPath;
}): Parameters<typeof createUpgradeBefore>[0] => ({
  selection: SELECTION,
  catalogues: [],
  check: {
    repoRoot: request.repoRoot,
    installRoot: request.installRoot,
    moduleExtension: ".ts",
    assessment: SELECTION.assessment,
    fileText: { exists: vi.fn(), read: vi.fn() },
    modules: { load: vi.fn() },
    path: {
      join: vi.fn(),
      joinRepository: vi.fn(),
      relative: vi.fn(),
      directoryOf: vi.fn(),
      repositoryDirectoryOf: vi.fn(),
      resolve: vi.fn(),
      fromFileUrl: vi.fn(),
    },
    git: {
      trackedPaths: vi.fn().mockReturnValue({ outcome: "ok", value: [] }),
      changedSince: vi.fn(),
      textInBase: vi.fn(),
      renamedSince: vi.fn(),
    },
    exceptionRepository: { read: vi.fn() },
    exceptionEntryParser: {
      parseExceptionEntries: vi.fn(),
      importedEntriesIn: vi.fn(),
      importSourcesOf: vi.fn(),
    },
    selectionRepository: { read: request.read },
  },
  measureVersionOne: vi.fn(),
  engine: { load: vi.fn() },
  sources: { settingsFile: vi.fn(), ruleSetRoot: vi.fn(), catalogue: vi.fn() },
  readPiece: vi.fn(),
  projection: { inspect: vi.fn(), prepare: vi.fn(), mapImportsToVersionTwo: vi.fn() },
  loadFailureDetail: () => "selection is absent",
  projectionFile: request.projectionFile,
});

describe("createUpgradeBefore", () => {
  it("reads the version one selection once, at first use, and shares the refusal across its calls", async () => {
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const file = createRepoPath(PROJECTION);
    assert(file.outcome === "ok");
    const read = vi
      .fn<SelectionRepository["read"]>()
      .mockReturnValue({ outcome: "failed", error: ABSENT });
    const input = createUpgradeInputs({ read, repoRoot, installRoot, projectionFile: file.value });

    const before = createUpgradeBefore(input);
    const readsBeforeUse = [...read.mock.calls];
    const report = await before.report();
    const findings = await before.enginePass.findingsFor({ records: [] });
    const projections = await before.prepareProjections([]);
    const projectionImports = await before.mapProjectionImports({
      records: [],
      file: file.value,
      text: VERSION_ONE_TEXT,
    });

    expect({ readsBeforeUse, report, findings, projections, projectionImports }).toEqual({
      readsBeforeUse: [],
      report: { outcome: "failed", error: ABSENT },
      findings: {
        outcome: "failed",
        error: { kind: "version-one-run-failed", detail: "selection is absent" },
      },
      projections: { outcome: "failed", error: ABSENT },
      projectionImports: { outcome: "failed", error: ABSENT },
    });
    expect(read).toHaveBeenCalledExactlyOnceWith();
    expect(input.check.git.trackedPaths).not.toHaveBeenCalled();
    expect(input.projection.inspect).not.toHaveBeenCalled();
    expect(input.projection.mapImportsToVersionTwo).not.toHaveBeenCalled();
  });

  it("measures version 1 under the projection file it is handed, naming every other file the inspection names as a package file", async () => {
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const paths = everyOk({ entries: [PROJECTION, PACKAGE_A] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [rootProjection, projectionFile] = paths.value;
    const inspection = { ...INSPECTED, files: [rootProjection, projectionFile] };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const piece = createPiece(firstEdition.value);
    const read = vi.fn<SelectionRepository["read"]>().mockReturnValue({
      outcome: "ok",
      value: createEslintSelection(firstEdition.value),
    });
    const input = createUpgradeInputs({ read, repoRoot, installRoot, projectionFile });
    const measureVersionOne = vi
      .fn<typeof input.measureVersionOne>()
      .mockResolvedValue({ outcome: "ok", value: ESLINT_MEASURED });
    const before = createUpgradeBefore({
      ...input,
      selection: { ...SELECTION, clauses: [[CLAUSE, { state: "run", mechanism: "eslint" }]] },
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: CATALOGUE }],
      sources: SOURCES,
      readPiece: vi.fn().mockReturnValue({ outcome: "ok", value: piece }),
      projection: {
        inspect: async () => ({ outcome: "ok", value: inspection }),
        prepare: vi.fn(),
        mapImportsToVersionTwo: vi.fn(),
      },
      measureVersionOne,
      engine: {
        load: vi.fn<NamedEnginePort["load"]>().mockResolvedValue({
          outcome: "ok",
          value: {
            run: vi.fn<LoadedEngine["run"]>(),
            project: async () => ({ outcome: "ok", value: [] }),
          },
        }),
      },
    });

    const found = await before.enginePass.findingsFor({ records: [] });

    expect(found).toEqual({
      outcome: "ok",
      value: {
        findings: [],
        runs: [{ mechanism: "eslint", coverableKinds: [], nativeExceptions: [] }],
      },
    });
    expect(measureVersionOne).toHaveBeenCalledExactlyOnceWith({
      run: expect.objectContaining({
        bindings: [expect.objectContaining({ engine: "eslint" })],
      }),
      projection: {
        settingsFile: "disciplines.json",
        projectionFile: "packages/a/disciplines.eslint.mjs",
        packageFiles: ["disciplines.eslint.mjs"],
        rules: new Map([["loop-keyword#loops", "hone/no-loops"]]),
      },
    });
  });

  it("asks the engine to map a version 1 projection's imports for the version 1 ESLint selection", async () => {
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const file = createRepoPath(PROJECTION);
    assert(file.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const read = vi.fn<SelectionRepository["read"]>().mockReturnValue({
      outcome: "ok",
      value: createEslintSelection(firstEdition.value),
    });
    const input = createUpgradeInputs({ read, repoRoot, installRoot, projectionFile: file.value });
    const mapImportsToVersionTwo = vi
      .fn<typeof input.projection.mapImportsToVersionTwo>()
      .mockResolvedValue({ outcome: "ok", value: VERSION_TWO_TEXT });
    const before = createUpgradeBefore({
      ...input,
      projection: { inspect: vi.fn(), prepare: vi.fn(), mapImportsToVersionTwo },
    });

    const mapped = await before.mapProjectionImports({
      records: [],
      file: file.value,
      text: VERSION_ONE_TEXT,
    });

    expect(mapped).toEqual({ outcome: "ok", value: VERSION_TWO_TEXT });
    expect(mapImportsToVersionTwo).toHaveBeenCalledExactlyOnceWith({
      projection: {
        repoRoot,
        installRoot,
        declaredConfigRoots: [],
        trackedPaths: [],
        clauses: [
          {
            address: CLAUSE,
            anchor: { kind: "file" },
            pieceRoot: "/install/eslint/loop-keyword/loops",
            settings: {},
            clauseSettings: {},
            edition: firstEdition.value,
          },
        ],
        records: [],
      },
      file: PROJECTION,
      text: VERSION_ONE_TEXT,
    });
  });

  it("names the ESLint runner when the engine cannot map a version 1 projection's imports", async () => {
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const file = createRepoPath(PROJECTION);
    assert(file.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const read = vi.fn<SelectionRepository["read"]>().mockReturnValue({
      outcome: "ok",
      value: createEslintSelection(firstEdition.value),
    });
    const input = createUpgradeInputs({ read, repoRoot, installRoot, projectionFile: file.value });
    const failure = {
      kind: "tool-failed",
      detail:
        "the version 1 projection imports the hone-cd2 rules, but no selected check draws on them",
    } as const;
    const before = createUpgradeBefore({
      ...input,
      projection: {
        inspect: vi.fn(),
        prepare: vi.fn(),
        mapImportsToVersionTwo: vi
          .fn<typeof input.projection.mapImportsToVersionTwo>()
          .mockResolvedValue({ outcome: "failed", error: failure }),
      },
    });

    const mapped = await before.mapProjectionImports({
      records: [],
      file: file.value,
      text: VERSION_ONE_TEXT,
    });

    expect(mapped).toEqual({
      outcome: "failed",
      error: { kind: "runner-failed", mechanism: "eslint", failure },
    });
  });

  it("measures the exception baseline from the tree the upgrade found, asking git for no base", async () => {
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const paths = everyOk({ entries: [PROJECTION, PACKAGE_A] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [projection, packageFile] = paths.value;
    const inspection = { ...INSPECTED, files: [projection, packageFile] };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const read = vi.fn<SelectionRepository["read"]>().mockReturnValue({
      outcome: "ok",
      value: createEslintSelection(firstEdition.value),
    });
    const input = createUpgradeInputs({ read, repoRoot, installRoot, projectionFile: projection });
    const parseExceptionEntries = vi.fn().mockReturnValue({ records: [], invalid: [] });
    const before = createUpgradeBefore({
      ...input,
      check: {
        ...input.check,
        exceptionRepository: { read: vi.fn().mockReturnValue({ outcome: "ok", value: [] }) },
        exceptionEntryParser: {
          parseExceptionEntries,
          importedEntriesIn: vi.fn().mockReturnValue("absent"),
          importSourcesOf: vi.fn(),
        },
      },
      sources: SOURCES,
      readPiece: vi.fn().mockReturnValue({ outcome: "ok", value: createPiece(firstEdition.value) }),
      projection: {
        inspect: async () => ({ outcome: "ok", value: inspection }),
        prepare: vi.fn(),
        mapImportsToVersionTwo: vi.fn(),
      },
    });

    await before.report();

    const [[parsed]] = parseExceptionEntries.mock.calls;

    expect({
      baseline: parsed.baseline,
      askedGit: [
        vi.mocked(input.check.git.changedSince).mock.calls,
        vi.mocked(input.check.git.textInBase).mock.calls,
        vi.mocked(input.check.git.renamedSince).mock.calls,
      ],
    }).toEqual({
      baseline: { measured: "no", base: { state: "not-given" } },
      askedGit: [[], [], []],
    });
  });
});
