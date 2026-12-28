import { assert, describe, expect, it, vi } from "vitest";

import type { CatalogueReadFailure } from "../../../domain/language-layer/catalogue-failure.ts";
import type {
  CatalogueHolding,
  Check,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import {
  createVersionOneContent,
  type UpgradeCatalogue,
  type VersionOneClause,
} from "../../../domain/records/upgrade/version-one-clauses.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { areAbsolutePaths } from "../../../domain/repository/absolute-paths.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { Result } from "../../../domain/result.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import type { Edition } from "../../../domain/rule-set/edition-types.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import type { TeamRuleSet } from "../../../domain/rule-set/rule-set-identity-types.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import { createMemberClauseIndex } from "../../../domain/rule-set/upgrade/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import type { CheckBinding, LintCheckBinding } from "../../../domain/runner/check-binding.ts";
import { DEFAULT_CONVENTIONS } from "../../../domain/settings/conventions.ts";
import { DEFAULT_TEST_FILES } from "../../../domain/settings/test-files.ts";
import type {
  LoadedEngine,
  NamedEngineFailure,
  NamedEnginePort,
} from "../../ports/engine/engine-port.ts";
import type { NamedEngineRun, NamedEngineRunRequest } from "../../ports/engine/engine-run.ts";
import type { RunnerLocation } from "../../ports/engine/runner-location.ts";
import type { BoundCatalogueOf } from "../../ports/symptom-catalogue-repository.ts";
import type { CheckedVersionOneProjection } from "../../ports/upgrade/version-one-measurement.ts";
import { createToolRuleContent, type ToolRuleContent } from "../../run/tool-catalogue.ts";
import {
  createNamedVersionOneEnginePass,
  type NamedVersionOnePassRequest,
} from "./named-version-one-engine-pass.ts";

const REPO = "/repo";
const INSTALL = "/install";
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
  engines: [{ name: "walker" }],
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

const PROJECTION = {
  settingsFile: "disciplines.json",
  packageFiles: [],
  rules: new Map(),
} satisfies Omit<CheckedVersionOneProjection, "projectionFile">;

const WALKER_MEASURED = {
  report: {
    engine: "walker",
    coverableKinds: [],
    hits: [],
    measured: [],
    nativeExceptions: [],
    projection: "none",
    coverage: { kind: "scoped", candidateFiles: [], inapplicable: [] },
    comparedOutputs: [],
    slices: [],
    unprojectedFolders: [],
    misnamedRuleIds: [],
  },
  unappliedSlices: [],
} as const;

const createWalkerPiece = (edition: Edition) =>
  ({
    exceptions: "allowed",
    anchor: { kind: "file" },
    pieceRoot: "/install/walker/loop-keyword/loops",
    settings: {},
    declarations: {},
    forms: {},
    conventions: [],
    editions: { declared: [edition], default: edition, latest: edition },
  }) as const;

const LOOP_BINDING = {
  address: "loop-keyword#loops",
  ruleSet: TOOL_RULE_SET,
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/walker/loop-keyword/loops",
  settings: {},
  forms: {},
  settingValues: {},
} satisfies Omit<CheckBinding, "edition">;

const ESLINT_REPORT: NamedEngineRun = {
  ...WALKER_MEASURED.report,
  engine: "eslint",
  projection: "current",
};

const createPassRuleContent = (request: {
  readonly tool: SymptomCatalogue;
  readonly held: Result<CatalogueHolding, CatalogueReadFailure>;
  readonly installRoot: AbsolutePath;
}): ToolRuleContent =>
  createToolRuleContent({
    fileText: { exists: vi.fn(), read: vi.fn(), write: vi.fn() },
    path: { join: vi.fn() },
    installRoot: request.installRoot,
    boundCatalogueOf: vi.fn<BoundCatalogueOf>().mockReturnValue(request.held),
    tool: request.tool,
  });

const createCatalogueFixtures = (request: { readonly loops: ClauseAddress }) => {
  const catalogue: SymptomCatalogue = {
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

  const catalogueHeld = {
    outcome: "ok",
    value: { held: "catalogue", catalogue: catalogue },
  } as const;

  const eslintLoop: Check = { ...LOOP, engines: [{ name: "eslint" }] };

  const eslintCatalogue: SymptomCatalogue = { ...catalogue, checks: [eslintLoop] };

  const loopClause: VersionOneClause = {
    clause: request.loops,
    sight: { kind: "one-symptom", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
    checks: [LOOP],
  };

  const upgradeCatalogue: UpgradeCatalogue = {
    ruleSet: TOOL_RULE_SET,
    catalogue,
    versionOneClauses: createMemberClauseIndex({ members: [loopClause] }),
  };

  const eslintUpgradeCatalogue: UpgradeCatalogue = {
    ruleSet: TOOL_RULE_SET,
    catalogue: eslintCatalogue,
    versionOneClauses: createMemberClauseIndex({
      members: [{ ...loopClause, checks: [eslintLoop] }],
    }),
  };

  return {
    catalogue,
    catalogueHeld,
    eslintCatalogue,
    upgradeCatalogue,
    eslintUpgradeCatalogue,
  };
};

const createInputFixtures = (request: {
  readonly loops: ClauseAddress;
  readonly installRoot: AbsolutePath;
}) => {
  const fixtures = createCatalogueFixtures(request);

  const input = {
    measureVersionOne: vi.fn<NamedVersionOnePassRequest["measureVersionOne"]>(),
    engine: { load: vi.fn<NamedEnginePort["load"]>() },
    selected: [{ address: request.loops, mechanism: "walker", exceptions: "allowed" }],
    selection: {
      version: 1,
      ruleSets: [],
      clauses: createMemberClauseIndex({
        members: [{ clause: request.loops, choice: { state: "run", mechanism: "walker" } }],
      }),
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "optional",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: createMemberClauseIndex({ members: [] }),
      checkEditions: "pinned",
    },
    versionOne: createVersionOneContent({ tool: fixtures.upgradeCatalogue, teams: [] }),
    moduleExtension: ".ts",
    path: { join: vi.fn() },
    modules: { load: vi.fn() },
    tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
    settingsPath: "hone.config.json",
    sources: { settingsFile: vi.fn(), ruleSetRoot: vi.fn() },
    ruleContent: createPassRuleContent({
      tool: fixtures.catalogue,
      held: fixtures.catalogueHeld,
      installRoot: request.installRoot,
    }),
    readPiece: vi.fn(),
    checkProjection: vi.fn(),
  } satisfies Omit<NamedVersionOnePassRequest, "repoRoot" | "installRoot">;

  const walkerLocation = {
    engine: "walker",
    moduleExtension: ".ts",
    path: input.path,
    modules: input.modules,
  } satisfies Omit<RunnerLocation, "installRoot">;

  return { ...fixtures, input, walkerLocation };
};

const createPassFixtures = (request: {
  readonly loops: ClauseAddress;
  readonly installRoot: AbsolutePath;
}) => {
  const fixtures = createInputFixtures(request);

  const eslintInput = {
    ...fixtures.input,
    selected: [{ address: request.loops, mechanism: "eslint", exceptions: "allowed" }],
    selection: {
      ...fixtures.input.selection,
      clauses: createMemberClauseIndex({
        members: [{ clause: request.loops, choice: { state: "run", mechanism: "eslint" } }],
      }),
    },
    versionOne: createVersionOneContent({ tool: fixtures.eslintUpgradeCatalogue, teams: [] }),
    sources: {
      ...fixtures.input.sources,
      ruleSetRoot: vi.fn().mockReturnValue({ outcome: "ok", value: INSTALL }),
    },
    ruleContent: createPassRuleContent({
      tool: fixtures.eslintCatalogue,
      held: { outcome: "ok", value: { held: "catalogue", catalogue: fixtures.eslintCatalogue } },
      installRoot: request.installRoot,
    }),
  } satisfies Omit<NamedVersionOnePassRequest, "repoRoot" | "installRoot">;

  const createTeamCatalogue = (acme: TeamRuleSet): UpgradeCatalogue => {
    const teamClause = { ...request.loops, ruleSet: acme };
    const teamLoop: Check = {
      ...LOOP,
      symptom: { ruleSet: acme, name: "loop-keyword" },
    };
    return {
      ruleSet: acme,
      catalogue: {
        ...fixtures.catalogue,
        symptoms: [{ ...LOOP_KEYWORD, ruleSet: acme }],
        reviewOnlyChecks: [],
        checks: [teamLoop],
      },
      versionOneClauses: createMemberClauseIndex({
        members: [
          {
            clause: teamClause,
            sight: { kind: "one-symptom", symptom: teamLoop.symptom },
            checks: [teamLoop],
          },
        ],
      }),
    };
  };

  return { ...fixtures, eslintInput, createTeamCatalogue };
};

const ESLINT_LOOP_BINDING = {
  address: "loop-keyword#loops",
  ruleSet: TOOL_RULE_SET,
  engine: "eslint",
  anchor: { kind: "file" },
  pieceRoot: "/install/walker/loop-keyword/loops",
  settings: {},
  forms: {},
  settingValues: {},
  checkOptions: { kind: "piece" },
} satisfies Omit<LintCheckBinding, "edition">;

const WALKER_JUDGED_LOOP = {
  name: "loops",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword", title: "Loop keyword" },
  engines: [{ name: "walker" }],
};

const EMPTY_TREE_RUN = {
  files: [],
  trackedPaths: [],
  uncheckedPaths: [],
  answered: [],
  declaredConfigRoots: [],
  declaredConfigLookup: undefined,
  testFiles: DEFAULT_TEST_FILES,
  layers: [],
  generated: [],
  fixtures: DEFAULT_CONVENTIONS.fixtures,
  readChangedFiles: expect.any(Function),
} satisfies Omit<NamedEngineRunRequest, "bindings" | "repoRoot" | "installRoot" | "checks">;

const ESLINT_JUDGED_RUN = {
  ...EMPTY_TREE_RUN,
  checks: [
    {
      name: "loops",
      symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword", title: "Loop keyword" },
      engines: [{ name: "eslint" }],
    },
  ],
} satisfies Omit<NamedEngineRunRequest, "bindings" | "repoRoot" | "installRoot">;

describe("createNamedVersionOneEnginePass", () => {
  it("refuses a legacy selection whose clause cannot be matched to a named check", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const { input, upgradeCatalogue } = createPassFixtures({
      loops: loops.value,
      installRoot: installRoot.value,
    });
    const pass = createNamedVersionOneEnginePass({
      ...input,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      versionOne: createVersionOneContent({
        tool: { ...upgradeCatalogue, versionOneClauses: createMemberClauseIndex({ members: [] }) },
        teams: [],
      }),
    });

    const found = await pass.findingsFor({ records: [] });

    expect(found).toEqual({
      outcome: "failed",
      error: {
        kind: "version-one-settings-refused",
        refusals: [{ kind: "clause-without-check", clause: "CD-15#loops" }],
      },
    });
    expect(input.checkProjection).not.toHaveBeenCalled();
    expect(input.measureVersionOne).not.toHaveBeenCalled();
  });

  it("runs a selected Walker check on the loaded Walker engine, leaving the version 1 measurement to ESLint", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const absolutePaths = { repoRoot: REPO, installRoot: INSTALL };
    assert(areAbsolutePaths(absolutePaths));
    const { installRoot } = absolutePaths;
    const fixtures = createPassFixtures({ loops: loops.value, installRoot: installRoot });
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const location = { ...fixtures.walkerLocation, installRoot };
    const walkerPiece = createWalkerPiece(firstEdition.value);
    const loopBinding: CheckBinding = { ...LOOP_BINDING, edition: firstEdition.value };
    const measureVersionOne = vi.fn<NamedVersionOnePassRequest["measureVersionOne"]>();
    const run = vi
      .fn<LoadedEngine["run"]>()
      .mockResolvedValue({ outcome: "ok", value: WALKER_MEASURED.report });
    const load = vi.fn<NamedEnginePort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { run, project: async () => ({ outcome: "ok", value: [] }) },
    });
    const pass = createNamedVersionOneEnginePass({
      ...fixtures.input,
      ...absolutePaths,
      versionOne: createVersionOneContent({ tool: fixtures.upgradeCatalogue, teams: [] }),
      sources: {
        ...fixtures.input.sources,
        ruleSetRoot: vi.fn().mockReturnValue({ outcome: "ok", value: installRoot }),
      },
      readPiece: vi.fn().mockReturnValue({ outcome: "ok", value: walkerPiece }),
      checkProjection: vi.fn().mockResolvedValue({
        outcome: "ok",
        value: { ...PROJECTION, projectionFile: projectionFile.value },
      }),
      measureVersionOne,
      engine: { load },
    });

    const found = await pass.findingsFor({ records: [] });

    expect(found).toEqual({
      outcome: "ok",
      value: {
        findings: [],
        runs: [{ mechanism: "walker", coverableKinds: [], nativeExceptions: [] }],
      },
    });
    expect(load).toHaveBeenCalledExactlyOnceWith({
      ...location,
      readVendoredChanges: expect.any(Function),
    });
    expect(run).toHaveBeenCalledExactlyOnceWith({
      ...EMPTY_TREE_RUN,
      ...absolutePaths,
      bindings: [loopBinding],
      checks: [WALKER_JUDGED_LOOP],
    });
    expect(measureVersionOne).not.toHaveBeenCalled();
  });

  it("runs the engines with the changed files and vendored changes unavailable, since an upgrade compares against no base revision", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const { input, upgradeCatalogue } = createPassFixtures({
      loops: loops.value,
      installRoot: installRoot.value,
    });
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const walkerPiece = createWalkerPiece(firstEdition.value);
    const run = vi
      .fn<LoadedEngine["run"]>()
      .mockResolvedValue({ outcome: "ok", value: WALKER_MEASURED.report });
    const load = vi.fn<NamedEnginePort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { run, project: async () => ({ outcome: "ok", value: [] }) },
    });
    const pass = createNamedVersionOneEnginePass({
      ...input,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      versionOne: createVersionOneContent({ tool: upgradeCatalogue, teams: [] }),
      sources: {
        ...input.sources,
        ruleSetRoot: vi.fn().mockReturnValue({ outcome: "ok", value: installRoot.value }),
      },
      readPiece: vi.fn().mockReturnValue({ outcome: "ok", value: walkerPiece }),
      checkProjection: vi.fn().mockResolvedValue({
        outcome: "ok",
        value: { ...PROJECTION, projectionFile: projectionFile.value },
      }),
      measureVersionOne: vi.fn<NamedVersionOnePassRequest["measureVersionOne"]>(),
      engine: { load },
    });

    await pass.findingsFor({ records: [] });
    const [requestCall] = run.mock.calls;
    const [loadCall] = load.mock.calls;
    assert.isDefined(requestCall);
    assert.isDefined(loadCall);
    const [request] = requestCall;
    const [location] = loadCall;
    assert("readVendoredChanges" in location);
    const changed = request.readChangedFiles();
    const vendored = location.readVendoredChanges();

    expect(changed).toEqual({ measured: "no", base: { state: "not-given" } });
    expect(vendored).toEqual({ measured: "no", base: { state: "not-given" } });
  });

  it("keeps a tracked projected declaration available for import resolution without measuring it", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const fixtures = createPassFixtures({ loops: loops.value, installRoot: installRoot.value });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const walkerPiece = createWalkerPiece(firstEdition.value);
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const declaration = createRepoPath("hone.eslint.d.mts");
    assert(declaration.outcome === "ok");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const written = [{ kind: "write", file: declaration.value, text: "" }] as const;
    const run = vi
      .fn<LoadedEngine["run"]>()
      .mockResolvedValue({ outcome: "ok", value: WALKER_MEASURED.report });
    const load = vi.fn<NamedEnginePort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { run, project: async () => ({ outcome: "ok", value: written }) },
    });
    const pass = createNamedVersionOneEnginePass({
      ...fixtures.input,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      tree: { unchecked: [], tracked: [source.value, declaration.value], declaredConfigRoots: [] },
      versionOne: createVersionOneContent({ tool: fixtures.upgradeCatalogue, teams: [] }),
      sources: {
        ...fixtures.input.sources,
        ruleSetRoot: vi.fn().mockReturnValue({ outcome: "ok", value: installRoot.value }),
      },
      readPiece: vi.fn().mockReturnValue({ outcome: "ok", value: walkerPiece }),
      checkProjection: vi.fn().mockResolvedValue({
        outcome: "ok",
        value: { ...PROJECTION, projectionFile: projectionFile.value },
      }),
      engine: { load },
    });

    await pass.findingsFor({ records: [] });

    expect(run).toHaveBeenCalledExactlyOnceWith({
      ...EMPTY_TREE_RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      files: [source.value],
      trackedPaths: [source.value],
      uncheckedPaths: [declaration.value],
      bindings: [{ ...LOOP_BINDING, edition: firstEdition.value }],
      checks: [WALKER_JUDGED_LOOP],
    });
  });

  it("runs a team rule set's checks with their own rule set", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const { input, createTeamCatalogue, upgradeCatalogue } = createPassFixtures({
      loops: loops.value,
      installRoot: installRoot.value,
    });
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const teamCatalogue = createTeamCatalogue(acme);
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loopBinding: CheckBinding = { ...LOOP_BINDING, edition: firstEdition.value };
    const run = vi
      .fn<LoadedEngine["run"]>()
      .mockResolvedValue({ outcome: "ok", value: WALKER_MEASURED.report });
    const loaded: LoadedEngine = { run, project: async () => ({ outcome: "ok", value: [] }) };
    const pass = createNamedVersionOneEnginePass({
      ...input,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      versionOne: createVersionOneContent({ tool: upgradeCatalogue, teams: [teamCatalogue] }),
      sources: {
        ...input.sources,
        ruleSetRoot: vi.fn().mockReturnValue({ outcome: "ok", value: installRoot.value }),
      },
      readPiece: () => ({ outcome: "ok", value: createWalkerPiece(firstEdition.value) }),
      checkProjection: vi.fn().mockResolvedValue({
        outcome: "ok",
        value: { ...PROJECTION, projectionFile: projectionFile.value },
      }),
      engine: { load: async () => ({ outcome: "ok", value: loaded }) },
    });

    await pass.findingsFor({ records: [] });

    expect(run).toHaveBeenCalledExactlyOnceWith({
      ...EMPTY_TREE_RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      bindings: [loopBinding],
      checks: [
        WALKER_JUDGED_LOOP,
        {
          name: "loops",
          symptom: { ruleSet: { name: "acme" }, name: "loop-keyword", title: "Loop keyword" },
          engines: [{ name: "walker" }],
        },
      ],
    });
  });

  it("measures a selected ESLint check through the version 1 measurement", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const { eslintInput } = createPassFixtures({
      loops: loops.value,
      installRoot: installRoot.value,
    });
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const walkerPiece = createWalkerPiece(firstEdition.value);
    const judgedRun: NamedEngineRunRequest = {
      ...ESLINT_JUDGED_RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      bindings: [{ ...ESLINT_LOOP_BINDING, edition: firstEdition.value }],
    };
    const measureVersionOne = vi
      .fn<NamedVersionOnePassRequest["measureVersionOne"]>()
      .mockResolvedValue({ outcome: "ok", value: { report: ESLINT_REPORT, unappliedSlices: [] } });
    const run = vi.fn<LoadedEngine["run"]>();
    const load = vi.fn<NamedEnginePort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { run, project: async () => ({ outcome: "ok", value: [] }) },
    });
    const pass = createNamedVersionOneEnginePass({
      ...eslintInput,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      readPiece: vi.fn().mockReturnValue({ outcome: "ok", value: walkerPiece }),
      checkProjection: vi.fn().mockResolvedValue({
        outcome: "ok",
        value: { ...PROJECTION, projectionFile: projectionFile.value },
      }),
      measureVersionOne,
      engine: { load },
    });

    const found = await pass.findingsFor({ records: [] });

    expect({ found, measured: measureVersionOne.mock.calls, ranLoaded: run.mock.calls }).toEqual({
      found: {
        outcome: "ok",
        value: {
          findings: [],
          runs: [{ mechanism: "eslint", coverableKinds: [], nativeExceptions: [] }],
        },
      },
      measured: [
        [{ run: judgedRun, projection: { ...PROJECTION, projectionFile: projectionFile.value } }],
      ],
      ranLoaded: [],
    });
  });

  it("refuses naming the projection when an ESLint config stops including it", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const roots = { repoRoot: REPO, installRoot: INSTALL } as const;
    assert(areAbsolutePaths(roots));
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const { eslintInput } = createPassFixtures({
      loops: loops.value,
      installRoot: roots.installRoot,
    });
    const report: NamedEngineRun = {
      ...ESLINT_REPORT,
      projection: "not-included",
      projectionFile: projectionFile.value,
      cause: { kind: "eslint-file-outside-projection" },
    };
    const pass = createNamedVersionOneEnginePass({
      ...eslintInput,
      ...roots,
      readPiece: vi
        .fn()
        .mockReturnValue({ outcome: "ok", value: createWalkerPiece(firstEdition.value) }),
      checkProjection: vi.fn().mockResolvedValue({
        outcome: "ok",
        value: { ...PROJECTION, projectionFile: projectionFile.value },
      }),
      measureVersionOne: vi
        .fn<NamedVersionOnePassRequest["measureVersionOne"]>()
        .mockResolvedValue({ outcome: "ok", value: { report, unappliedSlices: [] } }),
      engine: {
        load: vi.fn<NamedEnginePort["load"]>().mockResolvedValue({
          outcome: "ok",
          value: { run: vi.fn(), project: async () => ({ outcome: "ok", value: [] }) },
        }),
      },
    });

    const found = await pass.findingsFor({ records: [] });

    expect(found).toEqual({
      outcome: "failed",
      error: {
        kind: "projection-not-current",
        file: projectionFile.value,
        state: "not-included",
      },
    });
  });

  it("measures a selected ESLint check through the loaded engine", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const { eslintInput } = createPassFixtures({
      loops: loops.value,
      installRoot: installRoot.value,
    });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const walkerPiece = createWalkerPiece(firstEdition.value);
    const judgedRun: NamedEngineRunRequest = {
      ...ESLINT_JUDGED_RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      bindings: [{ ...ESLINT_LOOP_BINDING, edition: firstEdition.value }],
    };
    const measureVersionOne = vi
      .fn<NamedVersionOnePassRequest["measureVersionOne"]>()
      .mockResolvedValue({ outcome: "ok", value: { report: ESLINT_REPORT, unappliedSlices: [] } });
    const run = vi
      .fn<LoadedEngine["run"]>()
      .mockResolvedValue({ outcome: "ok", value: ESLINT_REPORT });
    const load = vi.fn<NamedEnginePort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { run, project: async () => ({ outcome: "ok", value: [] }) },
    });
    const pass = createNamedVersionOneEnginePass({
      ...eslintInput,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      readPiece: vi.fn().mockReturnValue({ outcome: "ok", value: walkerPiece }),
      checkProjection: vi.fn().mockResolvedValue({ outcome: "ok", value: undefined }),
      measureVersionOne,
      engine: { load },
    });

    const found = await pass.findingsFor({ records: [] });

    expect({ found, measured: measureVersionOne.mock.calls, ranLoaded: run.mock.calls }).toEqual({
      found: {
        outcome: "ok",
        value: {
          findings: [],
          runs: [{ mechanism: "eslint", coverableKinds: [], nativeExceptions: [] }],
        },
      },
      measured: [],
      ranLoaded: [[judgedRun]],
    });
  });

  it("refuses with the settings failure when version 1's check bindings cannot be read", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const fixtures = createPassFixtures({ loops: loops.value, installRoot: installRoot.value });
    const pass = createNamedVersionOneEnginePass({
      ...fixtures.input,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      versionOne: createVersionOneContent({ tool: fixtures.upgradeCatalogue, teams: [] }),
      sources: {
        ...fixtures.input.sources,
        ruleSetRoot: vi.fn().mockReturnValue({
          outcome: "failed",
          error: { kind: "unknown-rule-set", name: "hone" },
        }),
      },
    });

    const found = await pass.findingsFor({ records: [] });

    expect(found).toEqual({
      outcome: "failed",
      error: {
        kind: "version-one-bindings-unread",
        failure: { kind: "unknown-rule-set", name: "hone" },
      },
    });
    expect(fixtures.input.checkProjection).not.toHaveBeenCalled();
  });

  it("refuses with the load failure when a selected check's engine cannot load", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const fixtures = createPassFixtures({ loops: loops.value, installRoot: installRoot.value });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const failure: NamedEngineFailure = {
      kind: "engine-failed",
      engine: "walker",
      failures: [
        { kind: "tool-failed", detail: { kind: "unconverted", text: "the parser crashed" } },
        {
          kind: "plugin-conflict",
          detail: { kind: "parser-text", parser: "eslint", text: "two plugins named acme" },
        },
      ],
    };
    const pass = createNamedVersionOneEnginePass({
      ...fixtures.input,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      versionOne: createVersionOneContent({ tool: fixtures.upgradeCatalogue, teams: [] }),
      sources: {
        ...fixtures.input.sources,
        ruleSetRoot: vi.fn().mockReturnValue({ outcome: "ok", value: installRoot.value }),
      },
      readPiece: vi
        .fn()
        .mockReturnValue({ outcome: "ok", value: createWalkerPiece(firstEdition.value) }),
      checkProjection: vi.fn().mockResolvedValue({ outcome: "ok", value: undefined }),
      engine: {
        load: vi
          .fn<NamedEnginePort["load"]>()
          .mockResolvedValue({ outcome: "failed", error: failure }),
      },
    });

    const found = await pass.findingsFor({ records: [] });

    expect(found).toEqual({
      outcome: "failed",
      error: { kind: "version-one-unloaded", failure },
    });
  });

  it("refuses a selected check that the rule content it is handed does not hold, though version 1 holds it", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const fixtures = createPassFixtures({ loops: loops.value, installRoot: installRoot.value });
    const pass = createNamedVersionOneEnginePass({
      ...fixtures.input,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      sources: {
        ...fixtures.input.sources,
        ruleSetRoot: vi.fn().mockReturnValue({ outcome: "ok", value: installRoot.value }),
      },
      ruleContent: createPassRuleContent({
        tool: { ...fixtures.catalogue, checks: [] },
        held: { outcome: "ok", value: { held: "catalogue", catalogue: fixtures.catalogue } },
        installRoot: installRoot.value,
      }),
    });

    const found = await pass.findingsFor({ records: [] });

    expect(found).toEqual({
      outcome: "failed",
      error: {
        kind: "version-one-bindings-unread",
        failure: { kind: "unknown-check", address: "loop-keyword#loops" },
      },
    });
    expect(fixtures.input.checkProjection).not.toHaveBeenCalled();
  });

  it("refuses when a check names a symptom no catalogue holds", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const fixtures = createPassFixtures({ loops: loops.value, installRoot: installRoot.value });
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const walkerPiece = createWalkerPiece(firstEdition.value);
    const pass = createNamedVersionOneEnginePass({
      ...fixtures.input,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      versionOne: createVersionOneContent({
        tool: {
          ...fixtures.upgradeCatalogue,
          catalogue: { ...fixtures.catalogue, symptoms: [] },
        },
        teams: [],
      }),
      sources: {
        ...fixtures.input.sources,
        ruleSetRoot: vi.fn().mockReturnValue({ outcome: "ok", value: installRoot.value }),
      },
      ruleContent: createPassRuleContent({
        tool: { ...fixtures.catalogue, symptoms: [] },
        held: {
          outcome: "ok",
          value: { held: "catalogue", catalogue: { ...fixtures.catalogue, symptoms: [] } },
        },
        installRoot: installRoot.value,
      }),
      readPiece: vi.fn().mockReturnValue({ outcome: "ok", value: walkerPiece }),
      checkProjection: vi.fn().mockResolvedValue({
        outcome: "ok",
        value: { ...PROJECTION, projectionFile: projectionFile.value },
      }),
    });

    const found = await pass.findingsFor({ records: [] });

    expect(found).toEqual({
      outcome: "failed",
      error: {
        kind: "version-one-unloaded",
        failure: {
          kind: "symptom-unheld",
          symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
        },
      },
    });
  });
});
