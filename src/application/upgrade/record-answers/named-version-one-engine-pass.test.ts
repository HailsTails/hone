import { assert, describe, expect, it, vi } from "vitest";

import type {
  Check,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import type { ClauseAddress, TeamRuleSet } from "../../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import type { Edition } from "../../../domain/rule-set/edition-types.ts";
import type { CheckBinding, LintCheckBinding } from "../../../domain/runner/check-binding.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { DEFAULT_TEST_FILES } from "../../../domain/settings/test-files.ts";
import type { LoadedEngine, NamedEnginePort } from "../../ports/engine/engine-port.ts";
import type { NamedEngineRun, NamedEngineRunRequest } from "../../ports/engine/engine-run.ts";
import type { RunnerLocation } from "../../ports/engine/runner-location.ts";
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
} satisfies Omit<Check, "clause">;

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
  projectionFile: repoPathOf("disciplines.eslint.mjs"),
  packageFiles: [],
  rules: new Map(),
};

const WALKER_MEASURED = {
  report: {
    mechanism: "walker",
    coverableKinds: [],
    hits: [],
    measured: [],
    nativeExceptions: [],
    projection: "none",
    coverage: { kind: "scoped", candidateFiles: [], inapplicable: [] },
    comparedOutputs: [],
    slices: [],
    nestedConfigurations: [],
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
  checkSettings: {},
} satisfies Omit<CheckBinding, "edition">;

const ESLINT_REPORT: NamedEngineRun = {
  ...WALKER_MEASURED.report,
  mechanism: "eslint",
  projection: "current",
};

const createCatalogueFixtures = (request: { readonly loops: ClauseAddress }) => {
  const loop: Check = { ...LOOP, clause: request.loops };

  const catalogue: SymptomCatalogue = {
    principles: [],
    rules: [],
    cases: [],
    recipes: [],
    recordKinds: [DEBT, AUTHORISED],
    symptoms: [LOOP_KEYWORD],
    clauses: [{ clause: request.loops, sight: { kind: "one-symptom", symptom: loop.symptom } }],
    checks: [loop],
    namedBans: [],
  };

  const catalogueHeld = {
    outcome: "ok",
    value: { held: "catalogue", catalogue: catalogue },
  } as const;

  const eslintLoop: Check = { ...loop, engines: [{ name: "eslint" }] };

  const eslintCatalogue: SymptomCatalogue = { ...catalogue, checks: [eslintLoop] };

  return { loop, catalogue, catalogueHeld, eslintCatalogue };
};

const createInputFixtures = (request: { readonly loops: ClauseAddress }) => {
  const fixtures = createCatalogueFixtures(request);

  const input = {
    measureVersionOne: vi.fn<NamedVersionOnePassRequest["measureVersionOne"]>(),
    engine: { load: vi.fn<NamedEnginePort["load"]>() },
    selected: [{ address: request.loops, mechanism: "walker", exceptions: "allowed" }],
    selection: {
      version: 1,
      ruleSets: [],
      clauses: [[request.loops, { state: "run", mechanism: "walker" }]],
      exclude: [],
      eslintConfigRoots: [],
      fileExceptionWhyChains: "optional",
      reportOutput: "full",
      assessment: { forfeiture: "this-run" },
      clauseSettings: [],
      checkEditions: "pinned",
    },
    catalogues: [],
    moduleExtension: ".ts",
    path: { join: vi.fn() },
    modules: { load: vi.fn() },
    tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
    settingsPath: "hone.config.json",
    sources: { settingsFile: vi.fn(), ruleSetRoot: vi.fn(), catalogue: vi.fn() },
    readPiece: vi.fn(),
    checkProjection: vi.fn(),
    loadFailureDetail: vi.fn(),
  } satisfies Omit<NamedVersionOnePassRequest, "repoRoot" | "installRoot">;

  const walkerLocation = {
    mechanism: "walker",
    moduleExtension: ".ts",
    path: input.path,
    modules: input.modules,
  } satisfies Omit<RunnerLocation, "installRoot">;

  return { ...fixtures, input, walkerLocation };
};

const createPassFixtures = (request: { readonly loops: ClauseAddress }) => {
  const fixtures = createInputFixtures(request);

  const eslintInput = {
    ...fixtures.input,
    selected: [{ address: request.loops, mechanism: "eslint", exceptions: "allowed" }],
    selection: {
      ...fixtures.input.selection,
      clauses: [[request.loops, { state: "run", mechanism: "eslint" }]],
    },
    catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: fixtures.eslintCatalogue }],
    sources: {
      ...fixtures.input.sources,
      ruleSetRoot: vi.fn().mockReturnValue({ outcome: "ok", value: INSTALL }),
      catalogue: vi.fn().mockReturnValue({
        outcome: "ok",
        value: { held: "catalogue", catalogue: fixtures.eslintCatalogue },
      }),
    },
  } satisfies Omit<NamedVersionOnePassRequest, "repoRoot" | "installRoot">;

  return { ...fixtures, eslintInput };
};

const ESLINT_LOOP_BINDING = {
  address: "loop-keyword#loops",
  ruleSet: TOOL_RULE_SET,
  engine: "eslint",
  anchor: { kind: "file" },
  pieceRoot: "/install/walker/loop-keyword/loops",
  settings: {},
  forms: {},
  checkSettings: {},
  checkOptions: { kind: "none" },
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

const createLoading = (request: {
  readonly run: LoadedEngine["run"];
  readonly projected: Awaited<ReturnType<LoadedEngine["project"]>>;
}) =>
  vi.fn<NamedEnginePort["load"]>().mockResolvedValue({
    outcome: "ok",
    value: {
      run: request.run,
      project: vi.fn<LoadedEngine["project"]>().mockResolvedValue(request.projected),
    },
  });

const createTeamCatalogue = (request: {
  readonly loop: Check;
  readonly clause: ClauseAddress;
  readonly catalogue: SymptomCatalogue;
  readonly acme: TeamRuleSet;
}): SymptomCatalogue => {
  const teamClause = { ...request.clause, ruleSet: request.acme };
  const teamLoop: Check = {
    ...request.loop,
    clause: teamClause,
    symptom: { ruleSet: request.acme, name: "loop-keyword" },
  };
  return {
    ...request.catalogue,
    symptoms: [{ ...LOOP_KEYWORD, ruleSet: request.acme }],
    clauses: [{ clause: teamClause, sight: { kind: "one-symptom", symptom: teamLoop.symptom } }],
    checks: [teamLoop],
  };
};

describe("createNamedVersionOneEnginePass", () => {
  it("refuses a legacy selection whose clause cannot be matched to a named check", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const { input } = createPassFixtures({ loops: loops.value });
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const pass = createNamedVersionOneEnginePass({ ...input, repoRoot, installRoot });

    const found = await pass.findingsFor({ records: [] });

    expect(found).toEqual({
      outcome: "failed",
      error: {
        kind: "version-one-run-failed",
        detail: "version one selection could not be bound to checks: clause-without-check",
      },
    });
    expect(input.checkProjection).not.toHaveBeenCalled();
    expect(input.measureVersionOne).not.toHaveBeenCalled();
  });

  it("runs a selected Walker check on the loaded Walker engine, leaving the version 1 measurement to ESLint", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const fixtures = createPassFixtures({ loops: loops.value });
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const walkerPiece = createWalkerPiece(firstEdition.value);
    const loopBinding: CheckBinding = { ...LOOP_BINDING, edition: firstEdition.value };
    const measureVersionOne = vi.fn<NamedVersionOnePassRequest["measureVersionOne"]>();
    const run = vi
      .fn<LoadedEngine["run"]>()
      .mockResolvedValue({ outcome: "ok", value: WALKER_MEASURED.report });
    const load = vi.fn<NamedEnginePort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: {
        run,
        project: vi.fn<LoadedEngine["project"]>().mockResolvedValue({ outcome: "ok", value: [] }),
      },
    });
    const pass = createNamedVersionOneEnginePass({
      ...fixtures.input,
      repoRoot,
      installRoot,
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: fixtures.catalogue }],
      sources: {
        ...fixtures.input.sources,
        ruleSetRoot: vi.fn().mockReturnValue({ outcome: "ok", value: installRoot }),
        catalogue: vi.fn().mockReturnValue(fixtures.catalogueHeld),
      },
      readPiece: vi.fn().mockReturnValue({ outcome: "ok", value: walkerPiece }),
      checkProjection: vi.fn().mockResolvedValue({ outcome: "ok", value: PROJECTION }),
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
    expect(load).toHaveBeenCalledExactlyOnceWith({ ...fixtures.walkerLocation, installRoot });
    expect(run).toHaveBeenCalledExactlyOnceWith({
      ...EMPTY_TREE_RUN,
      repoRoot,
      installRoot,
      bindings: [loopBinding],
      checks: [WALKER_JUDGED_LOOP],
    });
    expect(measureVersionOne).not.toHaveBeenCalled();
  });

  it("runs the engines with the changed files unavailable, since an upgrade compares against no base revision", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const { input, catalogue, catalogueHeld } = createPassFixtures({ loops: loops.value });
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const walkerPiece = createWalkerPiece(firstEdition.value);
    const run = vi
      .fn<LoadedEngine["run"]>()
      .mockResolvedValue({ outcome: "ok", value: WALKER_MEASURED.report });
    const load = vi.fn<NamedEnginePort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: {
        run,
        project: vi.fn<LoadedEngine["project"]>().mockResolvedValue({ outcome: "ok", value: [] }),
      },
    });
    const pass = createNamedVersionOneEnginePass({
      ...input,
      repoRoot,
      installRoot,
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }],
      sources: {
        ...input.sources,
        ruleSetRoot: vi.fn().mockReturnValue({ outcome: "ok", value: installRoot }),
        catalogue: vi.fn().mockReturnValue(catalogueHeld),
      },
      readPiece: vi.fn().mockReturnValue({ outcome: "ok", value: walkerPiece }),
      checkProjection: vi.fn().mockResolvedValue({ outcome: "ok", value: PROJECTION }),
      measureVersionOne: vi.fn<NamedVersionOnePassRequest["measureVersionOne"]>(),
      engine: { load },
    });

    await pass.findingsFor({ records: [] });
    const [[request]] = run.mock.calls;
    const changed = request.readChangedFiles();

    expect(changed).toEqual({ measured: "no", base: { state: "not-given" } });
  });

  it("leaves out of the run the files the loaded engines' projection would write", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const { input, catalogue, catalogueHeld } = createPassFixtures({ loops: loops.value });
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const walkerPiece = createWalkerPiece(firstEdition.value);
    const loopBinding: CheckBinding = { ...LOOP_BINDING, edition: firstEdition.value };
    const declaration = repoPathOf("hone.eslint.d.mts");
    const source = repoPathOf("src/a.ts");
    const run = vi
      .fn<LoadedEngine["run"]>()
      .mockResolvedValue({ outcome: "ok", value: WALKER_MEASURED.report });
    const load = createLoading({
      run,
      projected: { outcome: "ok", value: [{ kind: "write", file: declaration, text: "" }] },
    });
    const pass = createNamedVersionOneEnginePass({
      ...input,
      repoRoot,
      installRoot,
      tree: { unchecked: [], tracked: [source, declaration], declaredConfigRoots: [] },
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }],
      sources: {
        ...input.sources,
        ruleSetRoot: vi.fn().mockReturnValue({ outcome: "ok", value: installRoot }),
        catalogue: vi.fn().mockReturnValue(catalogueHeld),
      },
      readPiece: vi.fn().mockReturnValue({ outcome: "ok", value: walkerPiece }),
      checkProjection: vi.fn().mockResolvedValue({ outcome: "ok", value: PROJECTION }),
      engine: { load },
    });

    await pass.findingsFor({ records: [] });

    expect(run).toHaveBeenCalledExactlyOnceWith({
      repoRoot,
      installRoot,
      files: [source],
      trackedPaths: [source],
      uncheckedPaths: [],
      bindings: [loopBinding],
      checks: [WALKER_JUDGED_LOOP],
      answered: [],
      declaredConfigRoots: [],
      testFiles: DEFAULT_TEST_FILES,
      layers: [],
      generated: [],
      readChangedFiles: expect.any(Function),
    });
  });

  it("runs a team rule set's checks with their own rule set", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const fixtures = createPassFixtures({ loops: loops.value });
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const teamCatalogue = createTeamCatalogue({
      loop: fixtures.loop,
      clause: loops.value,
      catalogue: fixtures.catalogue,
      acme,
    });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loopBinding: CheckBinding = { ...LOOP_BINDING, edition: firstEdition.value };
    const run = vi
      .fn<LoadedEngine["run"]>()
      .mockResolvedValue({ outcome: "ok", value: WALKER_MEASURED.report });
    const loaded: LoadedEngine = { run, project: async () => ({ outcome: "ok", value: [] }) };
    const pass = createNamedVersionOneEnginePass({
      ...fixtures.input,
      repoRoot,
      installRoot,
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: fixtures.catalogue },
        { ruleSet: acme, catalogue: teamCatalogue },
      ],
      sources: {
        ...fixtures.input.sources,
        ruleSetRoot: vi.fn().mockReturnValue({ outcome: "ok", value: installRoot }),
        catalogue: () => fixtures.catalogueHeld,
      },
      readPiece: () => ({ outcome: "ok", value: createWalkerPiece(firstEdition.value) }),
      checkProjection: vi.fn().mockResolvedValue({ outcome: "ok", value: PROJECTION }),
      engine: { load: async () => ({ outcome: "ok", value: loaded }) },
    });

    await pass.findingsFor({ records: [] });

    expect(run).toHaveBeenCalledExactlyOnceWith({
      ...EMPTY_TREE_RUN,
      repoRoot,
      installRoot,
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
    const { eslintInput } = createPassFixtures({ loops: loops.value });
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const walkerPiece = createWalkerPiece(firstEdition.value);
    const judgedRun: NamedEngineRunRequest = {
      ...ESLINT_JUDGED_RUN,
      repoRoot,
      installRoot,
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
      value: {
        run,
        project: vi.fn<LoadedEngine["project"]>().mockResolvedValue({ outcome: "ok", value: [] }),
      },
    });
    const pass = createNamedVersionOneEnginePass({
      ...eslintInput,
      repoRoot,
      installRoot,
      readPiece: vi.fn().mockReturnValue({ outcome: "ok", value: walkerPiece }),
      checkProjection: vi.fn().mockResolvedValue({ outcome: "ok", value: PROJECTION }),
      measureVersionOne,
      engine: { load },
    });

    const found = await pass.findingsFor({ records: [] });

    expect({
      found,
      measured: measureVersionOne.mock.calls,
      ranLoaded: run.mock.calls,
    }).toEqual({
      found: {
        outcome: "ok",
        value: {
          findings: [],
          runs: [{ mechanism: "eslint", coverableKinds: [], nativeExceptions: [] }],
        },
      },
      measured: [[{ run: judgedRun, projection: PROJECTION }]],
      ranLoaded: [],
    });
  });

  it("measures a selected ESLint check through the loaded engine", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const { eslintInput } = createPassFixtures({ loops: loops.value });
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const walkerPiece = createWalkerPiece(firstEdition.value);
    const judgedRun: NamedEngineRunRequest = {
      ...ESLINT_JUDGED_RUN,
      repoRoot,
      installRoot,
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
      value: {
        run,
        project: vi.fn<LoadedEngine["project"]>().mockResolvedValue({ outcome: "ok", value: [] }),
      },
    });
    const pass = createNamedVersionOneEnginePass({
      ...eslintInput,
      repoRoot,
      installRoot,
      readPiece: vi.fn().mockReturnValue({ outcome: "ok", value: walkerPiece }),
      checkProjection: vi.fn().mockResolvedValue({ outcome: "ok", value: undefined }),
      measureVersionOne,
      engine: { load },
    });

    const found = await pass.findingsFor({ records: [] });

    expect({
      found,
      measured: measureVersionOne.mock.calls,
      ranLoaded: run.mock.calls,
    }).toEqual({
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

  it("refuses when a check names a symptom no catalogue holds", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const fixtures = createPassFixtures({ loops: loops.value });
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const walkerPiece = createWalkerPiece(firstEdition.value);
    const loadFailureDetail = vi.fn().mockReturnValue("the symptom is unheld");
    const pass = createNamedVersionOneEnginePass({
      ...fixtures.input,
      repoRoot,
      installRoot,
      loadFailureDetail,
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: { ...fixtures.catalogue, symptoms: [] } }],
      sources: {
        ...fixtures.input.sources,
        ruleSetRoot: vi.fn().mockReturnValue({ outcome: "ok", value: installRoot }),
        catalogue: vi.fn().mockReturnValue({
          outcome: "ok",
          value: { held: "catalogue", catalogue: { ...fixtures.catalogue, symptoms: [] } },
        }),
      },
      readPiece: vi.fn().mockReturnValue({ outcome: "ok", value: walkerPiece }),
      checkProjection: vi.fn().mockResolvedValue({ outcome: "ok", value: PROJECTION }),
    });

    const found = await pass.findingsFor({ records: [] });

    expect(found).toEqual({
      outcome: "failed",
      error: { kind: "version-one-run-failed", detail: "the symptom is unheld" },
    });
    expect(loadFailureDetail).toHaveBeenCalledWith({
      failure: {
        kind: "symptom-unheld",
        symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
      },
    });
  });
});
