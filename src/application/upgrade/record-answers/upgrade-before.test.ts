import { assert, describe, expect, it, vi } from "vitest";

import { createToolRuleSetInEffect } from "../../../domain/language-layer/rule-sets-in-effect.ts";
import type {
  AuthorisedLocationKind,
  Check,
  Symptom,
  SymptomCatalogue,
  UnboundRecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import { createVersionOneContent } from "../../../domain/records/upgrade/version-one-clauses.ts";
import type { FileUnreadable } from "../../../domain/report/upgrade/version-one-read-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { areAbsolutePaths } from "../../../domain/repository/absolute-paths.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import type { Result } from "../../../domain/result.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import type { Edition } from "../../../domain/rule-set/edition-types.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import { createMemberClauseIndex } from "../../../domain/rule-set/upgrade/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import type { RunnerFailures } from "../../../domain/runner/runner-failure.ts";
import type { ConsumerSelectionFile } from "../../../domain/settings/upgrade/selection/selection-file.ts";
import type { SelectionReading } from "../../../domain/settings/upgrade/selection/selection.ts";
import type { LoadedEngine, NamedEnginePort } from "../../ports/engine/engine-port.ts";
import type { SelectionRepository } from "../../ports/upgrade/selection-repository.ts";
import type { VersionOneProjectionInspection } from "../../ports/upgrade/version-one-projection-port.ts";
import type { ToolRuleContent } from "../../run/tool-catalogue.ts";
import { createUpgradeBefore, mapClauseRuleIdsToCheckRules } from "./upgrade-before.ts";

const REPO = "/repo";
const INSTALL = "/install";

const UPGRADE_ROOTS = { repoRoot: REPO, installRoot: INSTALL };
const UPGRADE_FILES = {
  projectionFile: "disciplines.eslint.mjs",
  settingsFile: "hone.config.json",
};

const PACKAGE_FILES = {
  pkgFile: "packages/a/disciplines.eslint.mjs",
  settingsFile: "hone.config.json",
};

const MEASURED_FILES = { ...PACKAGE_FILES, rootFile: "disciplines.eslint.mjs" };

const SELECTION: ConsumerSelectionFile = {
  version: 1,
  ruleSets: [],
  clauses: createMemberClauseIndex({ members: [] }),
  exclude: [],
  eslintConfigRoots: [],
  fileExceptionWhyChains: "optional",
  reportOutput: "full",
  assessment: { forfeiture: "this-run" },
  clauseSettings: createMemberClauseIndex({ members: [] }),
  checkEditions: "pinned",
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

const LOOP = {
  name: "loops",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/loops.md",
  engines: [{ name: "eslint" }],
  forms: [],
  findingSpecifics: [],
} satisfies Check;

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
  reviewOnlyChecks: [],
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
    conventions: [],
    editions: { declared: [edition], default: edition, latest: edition },
  }) as const;

const ESLINT_MEASURED = {
  report: {
    engine: "eslint",
    coverableKinds: [],
    hits: [],
    measured: [],
    nativeExceptions: [],
    projection: "current",
    coverage: { kind: "scoped", candidateFiles: [], inapplicable: [] },
    comparedOutputs: [],
    slices: [],
    unprojectedFolders: [],
    misnamedRuleIds: [],
  },
  unappliedSlices: [],
} as const;

const createEslintSelection = (request: {
  readonly edition: Edition;
  readonly loops: ClauseAddress;
}): SelectionReading => ({
  selection: {
    selected: [{ address: request.loops, mechanism: "eslint", exceptions: "allowed" }],
    uncovered: [],
    notAdopted: [],
    notRun: [],
    editions: [],
  },
  bindings: [
    {
      mechanism: "eslint",
      clause: {
        address: request.loops,
        anchor: { kind: "file" },
        pieceRoot: "/install/eslint/loop-keyword/loops",
        settings: {},
        clauseSettings: {},
        edition: request.edition,
      },
    },
  ],
  clauseRoots: [],
  excluded: [],
  eslintConfigRoots: [],
  fileExceptionWhyChains: "optional",
});

const createSources = () => ({
  settingsFile: vi.fn(),
  ruleSetRoot: vi.fn().mockReturnValue({ outcome: "ok", value: INSTALL }),
});

const createToolContent = (): Pick<ToolRuleContent, "createRuleContent"> => ({
  createRuleContent: vi
    .fn<ToolRuleContent["createRuleContent"]>()
    .mockReturnValue({ outcome: "ok", value: createToolRuleSetInEffect({ tool: CATALOGUE }) }),
});

const createInspection = (request: {
  readonly rootFile: RepoPath;
  readonly pkgFile: RepoPath;
  readonly loops: ClauseAddress;
}): VersionOneProjectionInspection => ({
  files: [request.rootFile, request.pkgFile],
  clauseRuleIds: [{ clause: request.loops, ruleId: "hone/no-loops" }],
});

const VERSION_ONE_TEXT =
  'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-2/cd2/cd2.eslint-plugin.js";\n';

const createBeforeInput = (request: {
  readonly read: SelectionRepository["read"];
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly projectionFile: RepoPath;
  readonly settingsFile: RepoPath;
}): Parameters<typeof createUpgradeBefore>[0] => ({
  selection: SELECTION,
  versionOne: createVersionOneContent({
    tool: { catalogue: CATALOGUE, versionOneClauses: createMemberClauseIndex({ members: [] }) },
    teams: [],
  }),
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
      trackedEntries: vi.fn().mockReturnValue({ outcome: "ok", value: [] }),
      entriesNotInGit: vi.fn().mockReturnValue({ outcome: "ok", value: [] }),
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
  sources: { settingsFile: vi.fn(), ruleSetRoot: vi.fn() },
  ruleContent: { createRuleContent: vi.fn() },
  readPiece: vi.fn(),
  projection: { inspect: vi.fn(), prepare: vi.fn(), mapImportsToVersionTwo: vi.fn() },
  projectionFile: request.projectionFile,
  settingsFile: request.settingsFile,
});

const createEslintMeasuredBefore = (request: {
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly inspected: Result<VersionOneProjectionInspection, RunnerFailures>;
  readonly pkgFile: RepoPath;
  readonly settingsFile: RepoPath;
  readonly edition: Edition;
  readonly loops: ClauseAddress;
}) => {
  const read = vi.fn<SelectionRepository["read"]>().mockReturnValue({
    outcome: "ok",
    value: createEslintSelection({ edition: request.edition, loops: request.loops }),
  });
  const ruleContent = createToolContent();
  const input = createBeforeInput({
    read,
    repoRoot: request.repoRoot,
    installRoot: request.installRoot,
    projectionFile: request.pkgFile,
    settingsFile: request.settingsFile,
  });
  const measureVersionOne = vi
    .fn<typeof input.measureVersionOne>()
    .mockResolvedValue({ outcome: "ok", value: ESLINT_MEASURED });
  const before = createUpgradeBefore({
    ...input,
    selection: {
      ...SELECTION,
      clauses: createMemberClauseIndex({
        members: [{ clause: request.loops, choice: { state: "run", mechanism: "eslint" } }],
      }),
    },
    versionOne: createVersionOneContent({
      teams: [],
      tool: {
        catalogue: CATALOGUE,
        versionOneClauses: createMemberClauseIndex({
          members: [
            {
              clause: request.loops,
              sight: { kind: "one-symptom", symptom: LOOP.symptom },
              checks: [LOOP],
            },
          ],
        }),
      },
    }),
    sources: createSources(),
    ruleContent,
    readPiece: vi.fn().mockReturnValue({ outcome: "ok", value: createPiece(request.edition) }),
    projection: {
      inspect: async () => request.inspected,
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
  return { before, measureVersionOne, ruleContent };
};

describe("createUpgradeBefore", () => {
  it("reads the version one selection once, at first use, and shares the refusal across its calls", async () => {
    const UNREADABLE: FileUnreadable = {
      kind: "file-unreadable",
      path: "/repo/disciplines.json",
      detail: "EACCES",
    };
    const roots = UPGRADE_ROOTS;
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const files = UPGRADE_FILES;
    assert(areRepoPaths(files));
    const { projectionFile, settingsFile } = files;
    const read = vi
      .fn<SelectionRepository["read"]>()
      .mockReturnValue({ outcome: "failed", error: UNREADABLE });
    const input = createBeforeInput({ read, repoRoot, installRoot, projectionFile, settingsFile });

    const before = createUpgradeBefore(input);
    const readsBeforeUse = [...read.mock.calls];
    const report = await before.report();
    const findings = await before.enginePass.findingsFor({ records: [] });
    const projections = await before.prepareProjections([]);
    const projectionImports = await before.mapProjectionImports({
      records: [],
      file: projectionFile,
      text: VERSION_ONE_TEXT,
    });

    expect({ readsBeforeUse, report, findings, projections, projectionImports }).toEqual({
      readsBeforeUse: [],
      report: { outcome: "failed", error: { kind: "load-failed", failure: UNREADABLE } },
      findings: {
        outcome: "failed",
        error: { kind: "version-one-unloaded", failure: UNREADABLE },
      },
      projections: { outcome: "failed", error: UNREADABLE },
      projectionImports: { outcome: "failed", error: UNREADABLE },
    });
    expect(read).toHaveBeenCalledExactlyOnceWith();
    expect(input.check.git.trackedEntries).not.toHaveBeenCalled();
    expect(input.projection.inspect).not.toHaveBeenCalled();
    expect(input.projection.mapImportsToVersionTwo).not.toHaveBeenCalled();
  });

  it("finds a clean eslint run when version 1 is measured under the projection file it is handed", async () => {
    const roots = UPGRADE_ROOTS;
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const projections = MEASURED_FILES;
    assert(areRepoPaths(projections));
    const { pkgFile, settingsFile, rootFile } = projections;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const { before } = createEslintMeasuredBefore({
      repoRoot,
      installRoot,
      inspected: {
        outcome: "ok",
        value: createInspection({ rootFile, pkgFile, loops: loops.value }),
      },
      pkgFile,
      settingsFile,
      edition: firstEdition.value,
      loops: loops.value,
    });

    const found = await before.enginePass.findingsFor({ records: [] });

    expect(found).toEqual({
      outcome: "ok",
      value: {
        findings: [],
        runs: [{ mechanism: "eslint", coverableKinds: [], nativeExceptions: [] }],
      },
    });
  });

  it("reads the settings of its named pass through the rule content it is handed", async () => {
    const roots = UPGRADE_ROOTS;
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const projections = MEASURED_FILES;
    assert(areRepoPaths(projections));
    const { pkgFile, settingsFile, rootFile } = projections;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const { before, ruleContent } = createEslintMeasuredBefore({
      repoRoot,
      installRoot,
      inspected: {
        outcome: "ok",
        value: createInspection({ rootFile, pkgFile, loops: loops.value }),
      },
      pkgFile,
      settingsFile,
      edition: firstEdition.value,
      loops: loops.value,
    });

    await before.enginePass.findingsFor({ records: [] });

    expect(ruleContent.createRuleContent).toHaveBeenCalledExactlyOnceWith({
      listed: ["hone"],
      readRuleSetRoot: expect.any(Function),
    });
  });

  it("refuses a version 1 config root git tracks nothing under, naming the settings file it is handed", async () => {
    const roots = UPGRADE_ROOTS;
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const files = {
      projectionFile: "disciplines.eslint.mjs",
      settingsFile: "config/hone.config.json",
      gone: "packages/gone",
    };
    assert(areRepoPaths(files));
    const { projectionFile, settingsFile, gone } = files;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const selected = createEslintSelection({ edition: firstEdition.value, loops: loops.value });
    const read = vi
      .fn<SelectionRepository["read"]>()
      .mockReturnValue({ outcome: "ok", value: { ...selected, eslintConfigRoots: [gone] } });
    const input = createBeforeInput({ read, repoRoot, installRoot, projectionFile, settingsFile });

    const projections = await createUpgradeBefore(input).prepareProjections([]);

    expect(projections).toEqual({
      outcome: "failed",
      error: { kind: "config-root-untracked", root: gone, settingsFile },
    });
  });

  it("refuses with version 1's load failure when its projection cannot be inspected", async () => {
    const roots = UPGRADE_ROOTS;
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const files = PACKAGE_FILES;
    assert(areRepoPaths(files));
    const { pkgFile, settingsFile } = files;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const failures: RunnerFailures = [
      { kind: "tool-failed", detail: { kind: "unconverted", text: "the parser crashed" } },
      {
        kind: "plugin-conflict",
        detail: { kind: "parser-text", parser: "eslint", text: "two plugins named acme" },
      },
    ];
    const { before, measureVersionOne } = createEslintMeasuredBefore({
      repoRoot,
      installRoot,
      inspected: { outcome: "failed", error: failures },
      pkgFile,
      settingsFile,
      edition: firstEdition.value,
      loops: loops.value,
    });

    const found = await before.enginePass.findingsFor({ records: [] });

    expect(found).toEqual({
      outcome: "failed",
      error: {
        kind: "version-one-unloaded",
        failure: { kind: "runner-failed", mechanism: "eslint", failures },
      },
    });
    expect(measureVersionOne).not.toHaveBeenCalled();
  });

  it("measures version 1 under the projection file it is handed, naming every other file the inspection names as a package file", async () => {
    const roots = UPGRADE_ROOTS;
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const projections = MEASURED_FILES;
    assert(areRepoPaths(projections));
    const { pkgFile, settingsFile, rootFile } = projections;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const { before, measureVersionOne } = createEslintMeasuredBefore({
      repoRoot,
      installRoot,
      inspected: {
        outcome: "ok",
        value: createInspection({ rootFile, pkgFile, loops: loops.value }),
      },
      pkgFile,
      settingsFile,
      edition: firstEdition.value,
      loops: loops.value,
    });

    await before.enginePass.findingsFor({ records: [] });
    const [measuredCall] = measureVersionOne.mock.calls;
    assert.isDefined(measuredCall);
    const [measured] = measuredCall;

    expect(measureVersionOne).toHaveBeenCalledOnce();
    expect(measured.projection).toEqual({
      settingsFile: "disciplines.json",
      projectionFile: "packages/a/disciplines.eslint.mjs",
      packageFiles: ["disciplines.eslint.mjs"],
      rules: new Map([["loop-keyword#loops", "hone/no-loops"]]),
    });
  });

  it("measures version 1 with a run that binds the loop clause to its ESLint piece", async () => {
    const roots = UPGRADE_ROOTS;
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const projections = MEASURED_FILES;
    assert(areRepoPaths(projections));
    const { pkgFile, settingsFile, rootFile } = projections;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const { before, measureVersionOne } = createEslintMeasuredBefore({
      repoRoot,
      installRoot,
      inspected: {
        outcome: "ok",
        value: createInspection({ rootFile, pkgFile, loops: loops.value }),
      },
      pkgFile,
      settingsFile,
      edition: firstEdition.value,
      loops: loops.value,
    });

    await before.enginePass.findingsFor({ records: [] });
    const [measuredCall] = measureVersionOne.mock.calls;
    assert.isDefined(measuredCall);
    const [measured] = measuredCall;

    expect(measured.run.bindings).toEqual([
      {
        address: "loop-keyword#loops",
        anchor: { kind: "file" },
        checkOptions: { kind: "piece" },
        settingValues: {},
        edition: "1",
        engine: "eslint",
        forms: {},
        pieceRoot: "/install/eslint/loop-keyword/loops",
        ruleSet: TOOL_RULE_SET,
        settings: {},
      },
    ]);
  });

  it("measures version 1 with a run that holds the loop check, no answered files and no changed-files base", async () => {
    const roots = UPGRADE_ROOTS;
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const projections = MEASURED_FILES;
    assert(areRepoPaths(projections));
    const { pkgFile, settingsFile, rootFile } = projections;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const { before, measureVersionOne } = createEslintMeasuredBefore({
      repoRoot,
      installRoot,
      inspected: {
        outcome: "ok",
        value: createInspection({ rootFile, pkgFile, loops: loops.value }),
      },
      pkgFile,
      settingsFile,
      edition: firstEdition.value,
      loops: loops.value,
    });

    await before.enginePass.findingsFor({ records: [] });
    const [measuredCall] = measureVersionOne.mock.calls;
    assert.isDefined(measuredCall);
    const [measured] = measuredCall;

    const changedFiles = measured.run.readChangedFiles();

    expect(measured.run.answered).toEqual([]);
    expect(measured.run.checks).toEqual([
      {
        engines: [{ name: "eslint" }],
        name: "loops",
        symptom: { name: "loop-keyword", ruleSet: TOOL_RULE_SET, title: "Loop keyword" },
      },
    ]);
    expect(changedFiles).toEqual({ measured: "no", base: { state: "not-given" } });
  });

  it("measures version 1 with a run over the repository's own roots, fixtures and test file layout", async () => {
    const roots = UPGRADE_ROOTS;
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const projections = MEASURED_FILES;
    assert(areRepoPaths(projections));
    const { pkgFile, settingsFile, rootFile } = projections;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const { before, measureVersionOne } = createEslintMeasuredBefore({
      repoRoot,
      installRoot,
      inspected: {
        outcome: "ok",
        value: createInspection({ rootFile, pkgFile, loops: loops.value }),
      },
      pkgFile,
      settingsFile,
      edition: firstEdition.value,
      loops: loops.value,
    });

    await before.enginePass.findingsFor({ records: [] });
    const [measuredCall] = measureVersionOne.mock.calls;
    assert.isDefined(measuredCall);
    const [measured] = measuredCall;

    expect(measured.run).toEqual({
      answered: [],
      bindings: expect.any(Array),
      checks: expect.any(Array),
      declaredConfigRoots: [],
      files: [],
      fixtures: [],
      generated: [],
      installRoot: INSTALL,
      layers: [],
      readChangedFiles: expect.any(Function),
      repoRoot: REPO,
      testFiles: { folders: [], integrationSuffixes: ["integration"], suffixes: ["test", "spec"] },
      trackedPaths: [],
      uncheckedPaths: [],
    });
  });

  it("asks the engine to map a version 1 projection's imports for the version 1 ESLint selection", async () => {
    const VERSION_TWO_TEXT = 'import piece0 from "@hailstails/hone/reused-rules/eslint";\n';
    const roots = UPGRADE_ROOTS;
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const files = UPGRADE_FILES;
    assert(areRepoPaths(files));
    const { projectionFile, settingsFile } = files;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const read = vi.fn<SelectionRepository["read"]>().mockReturnValue({
      outcome: "ok",
      value: createEslintSelection({ edition: firstEdition.value, loops: loops.value }),
    });
    const input = createBeforeInput({ read, repoRoot, installRoot, projectionFile, settingsFile });
    const versionTwoImports = { text: VERSION_TWO_TEXT, droppedNamespaces: ["hone-cd2"] };
    const mapImportsToVersionTwo = vi
      .fn<typeof input.projection.mapImportsToVersionTwo>()
      .mockResolvedValue({ outcome: "ok", value: versionTwoImports });
    const before = createUpgradeBefore({
      ...input,
      projection: { inspect: vi.fn(), prepare: vi.fn(), mapImportsToVersionTwo },
    });

    const mapped = await before.mapProjectionImports({
      records: [],
      file: projectionFile,
      text: VERSION_ONE_TEXT,
    });

    expect(mapped).toEqual({ outcome: "ok", value: versionTwoImports });
    expect(mapImportsToVersionTwo).toHaveBeenCalledExactlyOnceWith({
      projection: {
        repoRoot,
        installRoot,
        declaredConfigRoots: [],
        trackedPaths: [],
        clauses: [
          {
            address: loops.value,
            anchor: { kind: "file" },
            pieceRoot: "/install/eslint/loop-keyword/loops",
            settings: {},
            clauseSettings: {},
            edition: firstEdition.value,
          },
        ],
        records: [],
      },
      file: projectionFile,
      text: VERSION_ONE_TEXT,
    });
  });

  it("asks the engine to map a version 1 projection's imports over the config roots version 1 declares", async () => {
    assert(areAbsolutePaths(UPGRADE_ROOTS));
    const paths = {
      ...UPGRADE_FILES,
      packageRoot: "packages/a",
      packageConfig: "packages/a/eslint.config.mjs",
    };
    assert(areRepoPaths(paths));
    const { projectionFile, settingsFile, packageRoot, packageConfig } = paths;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const selected = createEslintSelection({ edition: firstEdition.value, loops: loops.value });
    const input = createBeforeInput({
      read: () => ({ outcome: "ok", value: { ...selected, eslintConfigRoots: [packageRoot] } }),
      ...UPGRADE_ROOTS,
      projectionFile,
      settingsFile,
    });
    const mapImportsToVersionTwo = vi
      .fn<typeof input.projection.mapImportsToVersionTwo>()
      .mockResolvedValue({ outcome: "ok", value: { text: "", droppedNamespaces: [] } });
    const before = createUpgradeBefore({
      ...input,
      check: {
        ...input.check,
        fileText: { exists: () => "present", read: vi.fn() },
        path: { ...input.check.path, join: () => "/repo/packages/a/eslint.config.mjs" },
        git: {
          ...input.check.git,
          trackedEntries: () => ({ outcome: "ok", value: [{ kind: "file", path: packageConfig }] }),
        },
      },
      projection: { inspect: vi.fn(), prepare: vi.fn(), mapImportsToVersionTwo },
    });
    const projection = { records: [], file: projectionFile, text: VERSION_ONE_TEXT };

    await before.mapProjectionImports(projection);
    const [askedCall] = mapImportsToVersionTwo.mock.calls;
    assert.isDefined(askedCall);
    const [asked] = askedCall;

    expect(asked.projection).toEqual({
      ...UPGRADE_ROOTS,
      declaredConfigRoots: [packageRoot],
      trackedPaths: [packageConfig],
      clauses: [
        {
          address: loops.value,
          anchor: { kind: "file" },
          pieceRoot: "/install/eslint/loop-keyword/loops",
          settings: {},
          clauseSettings: {},
          edition: firstEdition.value,
        },
      ],
      records: [],
    });
  });

  it("names the ESLint runner when the engine cannot map a version 1 projection's imports", async () => {
    const roots = UPGRADE_ROOTS;
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const files = UPGRADE_FILES;
    assert(areRepoPaths(files));
    const { projectionFile, settingsFile } = files;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const read = vi.fn<SelectionRepository["read"]>().mockReturnValue({
      outcome: "ok",
      value: createEslintSelection({ edition: firstEdition.value, loops: loops.value }),
    });
    const input = createBeforeInput({ read, repoRoot, installRoot, projectionFile, settingsFile });
    const failure = {
      kind: "tool-failed",
      detail: {
        kind: "unconverted",
        text: "the folder of disciplines.eslint.mjs is not an absolute path",
      },
    } as const;
    const before = createUpgradeBefore({
      ...input,
      projection: {
        inspect: vi.fn(),
        prepare: vi.fn(),
        mapImportsToVersionTwo: vi
          .fn<typeof input.projection.mapImportsToVersionTwo>()
          .mockResolvedValue({ outcome: "failed", error: [failure] }),
      },
    });

    const mapped = await before.mapProjectionImports({
      records: [],
      file: projectionFile,
      text: VERSION_ONE_TEXT,
    });

    expect(mapped).toEqual({
      outcome: "failed",
      error: { kind: "runner-failed", mechanism: "eslint", failures: [failure] },
    });
  });

  it("projects version 1's ESLint clauses with its ESLint records, and gives the writes the engine made", async () => {
    const roots = UPGRADE_ROOTS;
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const files = {
      projectionFile: "disciplines.eslint.mjs",
      settingsFile: "hone.config.json",
      kept: "src/kept.ts",
    };
    assert(areRepoPaths(files));
    const { projectionFile, settingsFile, kept } = files;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const read = vi.fn<SelectionRepository["read"]>().mockReturnValue({
      outcome: "ok",
      value: createEslintSelection({ edition: firstEdition.value, loops: loops.value }),
    });
    const input = createBeforeInput({ read, repoRoot, installRoot, projectionFile, settingsFile });
    const eslintCarveOut = {
      kind: "file-carve-out",
      clause: loops.value,
      mechanism: "eslint",
      file: kept,
      reason: "legacy loop",
    } as const;
    const walkerCarveOut = { ...eslintCarveOut, mechanism: "walker" } as const;
    const writes = [{ path: projectionFile, effect: "written" }] as const;
    const prepare = vi
      .fn<typeof input.projection.prepare>()
      .mockResolvedValue({ outcome: "ok", value: writes });
    const before = createUpgradeBefore({
      ...input,
      projection: { inspect: vi.fn(), prepare, mapImportsToVersionTwo: vi.fn() },
    });

    const prepared = await before.prepareProjections([eslintCarveOut, walkerCarveOut]);

    expect(prepared).toEqual({ outcome: "ok", value: writes });
    expect(prepare).toHaveBeenCalledExactlyOnceWith({
      repoRoot,
      installRoot,
      declaredConfigRoots: [],
      trackedPaths: [],
      clauses: [
        {
          address: loops.value,
          anchor: { kind: "file" },
          pieceRoot: "/install/eslint/loop-keyword/loops",
          settings: {},
          clauseSettings: {},
          edition: firstEdition.value,
        },
      ],
      records: [eslintCarveOut],
    });
  });

  it("names the ESLint runner when the engine cannot project version 1", async () => {
    const roots = UPGRADE_ROOTS;
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const files = UPGRADE_FILES;
    assert(areRepoPaths(files));
    const { projectionFile, settingsFile } = files;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const read = vi.fn<SelectionRepository["read"]>().mockReturnValue({
      outcome: "ok",
      value: createEslintSelection({ edition: firstEdition.value, loops: loops.value }),
    });
    const input = createBeforeInput({ read, repoRoot, installRoot, projectionFile, settingsFile });
    const failure = {
      kind: "tool-failed",
      detail: { kind: "unconverted", text: "the projectionFile could not be written" },
    } as const;
    const before = createUpgradeBefore({
      ...input,
      projection: {
        inspect: vi.fn(),
        prepare: vi
          .fn<typeof input.projection.prepare>()
          .mockResolvedValue({ outcome: "failed", error: [failure] }),
        mapImportsToVersionTwo: vi.fn(),
      },
    });

    const prepared = await before.prepareProjections([]);

    expect(prepared).toEqual({
      outcome: "failed",
      error: { kind: "runner-failed", mechanism: "eslint", failures: [failure] },
    });
  });

  it("projects nothing, asking the engine nothing, when version 1 runs no clause on ESLint", async () => {
    const roots = UPGRADE_ROOTS;
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const files = UPGRADE_FILES;
    assert(areRepoPaths(files));
    const { projectionFile, settingsFile } = files;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const selection = createEslintSelection({ edition: firstEdition.value, loops: loops.value });
    const read = vi.fn<SelectionRepository["read"]>().mockReturnValue({
      outcome: "ok",
      value: { ...selection, bindings: [] },
    });
    const input = createBeforeInput({ read, repoRoot, installRoot, projectionFile, settingsFile });
    const before = createUpgradeBefore(input);

    const prepared = await before.prepareProjections([]);

    expect(prepared).toEqual({ outcome: "ok", value: [] });
    expect(input.projection.prepare).not.toHaveBeenCalled();
  });

  it("measures the exception baseline from the tree the upgrade found, asking git for no base", async () => {
    assert(areAbsolutePaths(UPGRADE_ROOTS));
    const files = { ...UPGRADE_FILES, ...PACKAGE_FILES };
    assert(areRepoPaths(files));
    const { projectionFile, settingsFile, pkgFile } = files;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const inspection = createInspection({ rootFile: projectionFile, pkgFile, loops: loops.value });
    const read = vi.fn<SelectionRepository["read"]>().mockReturnValue({
      outcome: "ok",
      value: createEslintSelection({ edition: firstEdition.value, loops: loops.value }),
    });
    const input = createBeforeInput({ read, ...UPGRADE_ROOTS, projectionFile, settingsFile });
    const parseExceptionEntries = vi
      .fn<typeof input.check.exceptionEntryParser.parseExceptionEntries>()
      .mockReturnValue({ records: [], invalid: [] });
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
      sources: createSources(),
      ruleContent: createToolContent(),
      readPiece: vi.fn().mockReturnValue({ outcome: "ok", value: createPiece(firstEdition.value) }),
      projection: {
        inspect: vi
          .fn<typeof input.projection.inspect>()
          .mockResolvedValue({ outcome: "ok", value: inspection }),
        prepare: vi.fn(),
        mapImportsToVersionTwo: vi.fn(),
      },
    });

    await before.report();

    const [parsedCall] = parseExceptionEntries.mock.calls;
    assert.isDefined(parsedCall);
    const [parsed] = parsedCall;
    const { changedSince, textInBase, renamedSince } = vi.mocked(input.check.git);
    const observed = {
      baseline: parsed.baseline,
      askedGit: [changedSince.mock.calls, textInBase.mock.calls, renamedSince.mock.calls],
    };

    expect(observed).toEqual({
      baseline: { measured: "no", base: { state: "not-given" } },
      askedGit: [[], [], []],
    });
  });
});

describe("mapClauseRuleIdsToCheckRules", () => {
  it("reads each check's rule id by the check's own clause", () => {
    const loopsAddress = createClauseAddress("CD-15#loops");
    assert(loopsAddress.outcome === "ok");
    const loops = loopsAddress.value;
    const classSyntaxAddress = createClauseAddress("CD-14#class-syntax");
    assert(classSyntaxAddress.outcome === "ok");
    const classSyntax = classSyntaxAddress.value;
    const checks = [
      ["loop-keyword#loops", loops],
      ["authored-class-or-this#class-keyword", classSyntax],
    ] as const;
    const clauseRuleIds = [
      { clause: classSyntax, ruleId: "hone/no-class-authoring" },
      { clause: loops, ruleId: "hone/no-loops" },
    ];

    const rules = mapClauseRuleIdsToCheckRules({ checks, clauseRuleIds });

    expect(rules).toEqual({
      outcome: "ok",
      value: [
        ["loop-keyword#loops", "hone/no-loops"],
        ["authored-class-or-this#class-keyword", "hone/no-class-authoring"],
      ],
    });
  });

  it("refuses a check whose clause the projection names no rule for", () => {
    const loopsAddress = createClauseAddress("CD-15#loops");
    assert(loopsAddress.outcome === "ok");
    const loops = loopsAddress.value;
    const classSyntaxAddress = createClauseAddress("CD-14#class-syntax");
    assert(classSyntaxAddress.outcome === "ok");
    const classSyntax = classSyntaxAddress.value;
    const checks = [["loop-keyword#loops", loops]] as const;
    const clauseRuleIds = [{ clause: classSyntax, ruleId: "hone/no-class-authoring" }];

    const rules = mapClauseRuleIdsToCheckRules({ checks, clauseRuleIds });

    expect(rules).toEqual({
      outcome: "failed",
      error: {
        kind: "check-without-projected-rule",
        check: "loop-keyword#loops",
      },
    });
  });
});
