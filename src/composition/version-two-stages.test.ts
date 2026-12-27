import { assert, describe, expect, it, vi } from "vitest";

import type { LoadedEngine, NamedEnginePort } from "../application/ports/engine/engine-port.ts";
import type { DirectoryPort } from "../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { GitCommitPort } from "../application/ports/git-commit-port.ts";
import type { GitPort, GitTreePort } from "../application/ports/git-port.ts";
import type { ModuleLoaderPort } from "../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../application/ports/host/path-port.ts";
import type { HeldRecords } from "../application/ports/records/records-source.ts";
import type { SettingsSources, SettingsSourcesOf } from "../application/ports/settings-sources.ts";
import type { NamedSettingsReading } from "../application/run/settings/read-settings.ts";
import type { ToolRuleContent } from "../application/run/tool-catalogue.ts";
import type { EngineStageRequest, VersionTwoStages } from "../application/run/version-two-run.ts";
import { createRuleContent } from "../domain/language-layer/rule-content.ts";
import { createToolRuleSetInEffect } from "../domain/language-layer/rule-sets-in-effect.ts";
import type {
  Case,
  Check,
  Engine,
  Pointed,
  Principle,
  Recipe,
  Rule,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../domain/language-layer/symptom-catalogue.ts";
import type { RecordsReading, SymptomReach } from "../domain/records/hone-records/hone-record.ts";
import type { AbsolutePath } from "../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../domain/repository/absolute-path.ts";
import { areAbsolutePaths } from "../domain/repository/absolute-paths.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../domain/repository/changed-files.ts";
import { createCommit } from "../domain/repository/commit.ts";
import type { RepoPath } from "../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../domain/repository/repo-path.ts";
import { areRepoPaths } from "../domain/repository/repo-paths.ts";
import type { ResolvedBase } from "../domain/repository/resolved-base.ts";
import { VENDORED_CHANGES_WITHOUT_BASE } from "../domain/repository/vendored-changes.ts";
import { createEdition } from "../domain/rule-set/create-edition.ts";
import { TOOL_RULE_SET } from "../domain/rule-set/rule-set-facts.ts";
import type { CheckBinding } from "../domain/runner/check-binding.ts";
import { type Conventions, DEFAULT_CONVENTIONS } from "../domain/settings/conventions.ts";
import { createSettingsSources } from "../infrastructure/hone-config-file/settings-sources.ts";
import { createRecordsFolder } from "../infrastructure/hone-records-folder/folder-layout/records-folder.ts";
import { createRecordsReader } from "../infrastructure/hone-records-folder/reading/records-reading.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import {
  createChildMeasuredStagesOver,
  mapEngineStageToEnginesRequest,
  type VersionTwoLocations,
  type VersionTwoPorts,
  createCatalogueStages,
  createVersionTwoStages,
} from "./version-two-stages.ts";

const WHOLE_SYMPTOM: SymptomReach = { reaches: "whole-symptom" };

const WALKER: Engine = { name: "walker" };

const ESLINT_ENGINE: Engine = { name: "eslint" };

const TESTS_ARE_OURS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "tests-are-ours",
  title: "Tests are ours",
};

const AT_A_BOUNDARY: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "external-behaviour-sits-at-a-boundary",
  title: "External behaviour sits at a boundary",
};

const ONE_PLACE_DECIDES: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "one-place-decides",
  title: "One place decides",
};

const NO_HIDDEN_EFFECTS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "no-hidden-effects",
  title: "No hidden effects",
};

const PORTS_DECLARED_INSIDE: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "ports-declared-inside",
  title: "Ports declared inside",
  principle: AT_A_BOUNDARY,
  standing: "accepted",
};

const WRITTEN_OUT_ANSWERS: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "written-out-answers",
  title: "Written-out answers",
  principle: TESTS_ARE_OURS,
  standing: "accepted",
};

const DOER_OR_ORCHESTRATOR: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "doer-or-orchestrator",
  title: "Doer or orchestrator",
  principle: ONE_PLACE_DECIDES,
  standing: "accepted",
};

const STRAIGHT_THROUGH_TESTS: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "straight-through-tests",
  title: "Straight-through tests",
  principle: TESTS_ARE_OURS,
  standing: "accepted",
};

const DECLARED_NOT_ASSERTED: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "declared-not-asserted",
  title: "Declared, not asserted",
  principle: ONE_PLACE_DECIDES,
  standing: "accepted",
};

const NEEDS_THE_CURRENT_TIME: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "needs-the-current-time-a-random-value-a-new-id-or-an-outside-ordering",
  title: "Needs the current time, a random value, a new id or an outside ordering",
  standing: "accepted",
  owes: [{ kind: "principle", principle: AT_A_BOUNDARY }],
};

const DOES_ONE_JOB: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "does-one-job",
  title: "Does one job",
  standing: "accepted",
  owes: [{ kind: "principle", principle: ONE_PLACE_DECIDES }],
};

const CHECKS_A_VALUE: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "checks-a-value-that-may-be-one-of-several-outcomes",
  title: "Checks a value that may be one of several outcomes",
  standing: "accepted",
  owes: [{ kind: "principle", principle: TESTS_ARE_OURS }],
};

const OWED_DECLARED_NOT_ASSERTED: Pointed = { kind: "rule", rule: DECLARED_NOT_ASSERTED };

const GIVES_A_VALUE_ITS_TYPE: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "gives-a-value-its-type",
  title: "Gives a value its type",
  standing: "accepted",
  owes: [OWED_DECLARED_NOT_ASSERTED],
};

const WORLD_VALUES_THROUGH_A_PORT: Recipe = {
  ruleSet: TOOL_RULE_SET,
  name: "world-values-through-a-port",
  title: "World values through a port",
  standing: "accepted",
  reason: { text: "the world reaches a unit through a port", standing: "accepted" },
};

const ASSERT_TO_NARROW: Recipe = {
  ruleSet: TOOL_RULE_SET,
  name: "assert-to-narrow",
  title: "Assert to narrow",
  standing: "accepted",
  reason: { text: "it narrows the type", standing: "accepted" },
};

const IT_EACH_OVER_TYPED_ROWS: Recipe = {
  ruleSet: TOOL_RULE_SET,
  name: "it-each-over-typed-rows",
  title: "it.each over typed rows",
  standing: "accepted",
  reason: { text: "each row is a case", standing: "accepted" },
};

const DEBT_KIND: UnboundRecordKind = {
  name: "debt",
  title: "Debt",
  phrase: "debt",
  todaysFormat: "file-carve-out",
};

const AUTHORISED_LOCATION_KIND: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const DATE_USED_DIRECTLY: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "date-used-directly",
  title: "Date used directly",
  seen: "Any use of `Date` outside the places that handle dates.",
  mayIndicate: [
    {
      case: NEEDS_THE_CURRENT_TIME,
      points: [
        { kind: "rule", rule: PORTS_DECLARED_INSIDE },
        { kind: "rule", rule: WRITTEN_OUT_ANSWERS },
      ],
    },
    { case: DOES_ONE_JOB, points: [{ kind: "rule", rule: DOER_OR_ORCHESTRATOR }] },
  ],
  breachUsuallySits: "in the unit that should be passed the time, often a doer doing two jobs",
  recipes: [WORLD_VALUES_THROUGH_A_PORT],
  correctUses: [
    {
      situation: "correct use",
      kind: AUTHORISED_LOCATION_KIND,
      at: "on the clock adapter",
      binds: [],
    },
  ],
};

const BRANCH_IN_A_TEST: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "branch-in-a-test",
  title: "Branch in a test",
  seen: "`if` in a test file.",
  mayIndicate: [
    {
      case: CHECKS_A_VALUE,
      points: [
        { kind: "rule", rule: STRAIGHT_THROUGH_TESTS },
        { kind: "principle", principle: NO_HIDDEN_EFFECTS },
      ],
    },
  ],
  breachUsuallySits:
    "in the unit's output type, where optional or loose shapes force the test to branch",
  recipes: [ASSERT_TO_NARROW, IT_EACH_OVER_TYPED_ROWS],
  correctUses: [],
};

const CLAIMED_TYPE: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "claimed-type",
  title: "Claimed type",
  seen: "A cast.",
  mayIndicate: [
    {
      case: GIVES_A_VALUE_ITS_TYPE,
      situation: "or needs it narrower",
      points: [{ kind: "rule", rule: DECLARED_NOT_ASSERTED }],
    },
  ],
  breachUsuallySits: "at the producer",
  recipes: [],
  correctUses: [
    {
      situation: "a schema proves the type",
      kind: AUTHORISED_LOCATION_KIND,
      binds: [],
    },
  ],
};

const CLOCK_CHECK = {
  name: "clock-sources",
  symptom: { ruleSet: TOOL_RULE_SET, name: "date-used-directly" },
  page: "date-used-directly/clock-sources.md",
  engines: [WALKER],
  forms: [],
  findingSpecifics: [],
} satisfies Check;

const TEST_BODY_CHECK = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" },
  page: "branch-in-a-test/test-body.md",
  engines: [WALKER],
  forms: [
    {
      name: "branching-with-if",
      fix: "The test branches because the unit can return more than one shape. Give each outcome its own test or make the return type express the one outcome callers can rely on.",
    },
  ],
  findingSpecifics: [],
} satisfies Check;

const CAST_CHECK = {
  name: "cast-expressions",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  page: "claimed-type/cast-expressions.md",
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
} satisfies Check;

const createReportCatalogue = (): SymptomCatalogue => ({
  principles: [TESTS_ARE_OURS, AT_A_BOUNDARY, ONE_PLACE_DECIDES, NO_HIDDEN_EFFECTS],
  rules: [
    PORTS_DECLARED_INSIDE,
    WRITTEN_OUT_ANSWERS,
    DOER_OR_ORCHESTRATOR,
    STRAIGHT_THROUGH_TESTS,
    DECLARED_NOT_ASSERTED,
  ],
  cases: [NEEDS_THE_CURRENT_TIME, DOES_ONE_JOB, CHECKS_A_VALUE, GIVES_A_VALUE_ITS_TYPE],
  recipes: [WORLD_VALUES_THROUGH_A_PORT, ASSERT_TO_NARROW, IT_EACH_OVER_TYPED_ROWS],
  recordKinds: [AUTHORISED_LOCATION_KIND, DEBT_KIND],
  symptoms: [DATE_USED_DIRECTLY, BRANCH_IN_A_TEST, CLAIMED_TYPE],
  reviewOnlyChecks: [],
  checks: [CLOCK_CHECK, TEST_BODY_CHECK, CAST_CHECK],
  namedBans: [{ outsideDependency: "lodash" }],
});

const REPO = "/repo";

const INSTALL = "/install";

const NOTHING_PRESENT: Pick<FileTextPort, "exists" | "read"> = {
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
  read: vi.fn<FileTextPort["read"]>().mockReturnValue({
    outcome: "failed",
    error: {
      kind: "unreadable",
      path: "/install/src/infrastructure/upgrade/version-one-names/version-one-names.json",
      detail: "ENOENT",
    },
  }),
};

const createGitListing = (request: { readonly tracked: GitPort["trackedEntries"] }): GitPort => ({
  trackedEntries: request.tracked,
  entriesNotInGit: vi.fn().mockReturnValue({ outcome: "ok", value: [] }),
  changedSince: vi.fn<GitPort["changedSince"]>().mockReturnValue({ outcome: "ok", value: [] }),
  textInBase: vi.fn<GitPort["textInBase"]>(),
  renamedSince: vi
    .fn<GitPort["renamedSince"]>()
    .mockReturnValue({ outcome: "ok", value: new Map() }),
});

const RECORDS_FOLDER = "hone-records";

const CLAIMED_TYPE_PLACE = "hone-records/debt/claimed-type.json";

const CLOCK_FILE = "src/clock.ts";

const CART_FILE = "src/cart.ts";

const BASKET_FILE = "src/basket.ts";

const CHANGED_FILE = "src/a.ts";

const NOTHING_READ: RecordsReading = {
  records: [],
  refused: [],
  notes: [],
  base: { measured: "no", base: { state: "not-given" } },
};

const createVersionTwoPorts = (request: {
  readonly git: GitPort;
  readonly recordsFolder: RepoPath;
  readonly settingsFile: RepoPath;
}): VersionTwoPorts => {
  const { recordsFolder, settingsFile } = request;
  return {
    fileText: { ...NOTHING_PRESENT, write: vi.fn<FileTextPort["write"]>() },
    path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
    namedEngine: { load: vi.fn() },
    modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
    git: request.git,
    gitCommit: {
      readCommit: vi.fn<GitCommitPort["readCommit"]>(),
      readMergeBase: vi.fn<GitCommitPort["readMergeBase"]>(),
    },
    gitTree: { pathsAt: vi.fn<GitTreePort["pathsAt"]>() },
    directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
    recordsSourceOf: (request) =>
      createRecordsFolder({
        ...request,
        recordsFolder,
        recordsReader: createRecordsReader({ recordsFolder, settingsFile }),
      }),
    settingsSourcesOf: createSettingsSources,
  };
};

const GIT_EMPTY = createGitListing({
  tracked: vi.fn<GitPort["trackedEntries"]>().mockReturnValue({ outcome: "ok", value: [] }),
});

const createStages = (request: {
  readonly git: GitPort;
  readonly recordsFolder: RepoPath;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly settingsFile: RepoPath;
}) =>
  createVersionTwoStages({
    settingsFile: request.settingsFile,
    ports: createVersionTwoPorts(request),
    locations: {
      repoRoot: request.repoRoot,
      installRoot: request.installRoot,
      moduleExtension: ".ts",
    },
  });

const SETTINGS: NamedSettingsReading = {
  available: [],
  selection: {
    selected: [],
    notAdopted: [],
    notRun: [],
    excluded: [],
    eslintConfigRoots: [],
  },
  runSettings: { reportOutput: "full", assessment: { forfeiture: "this-run" } },
  eslintConfigLookup: { lookup: "detected" },
  eslintProjectionKind: "mjs",
  target: undefined,
  conventions: DEFAULT_CONVENTIONS,
  content: createRuleContent<Check>({ catalogues: [] }),
  notes: [],
};

const STAGE_PATHS = { settingsFile: "hone.config.json", recordsFolder: RECORDS_FOLDER };

const CHANGE_PATHS = {
  ...STAGE_PATHS,
  debtPlace: CLAIMED_TYPE_PLACE,
  changedFile: CHANGED_FILE,
};

describe("mapEngineStageToEnginesRequest", () => {
  it("hands the engines the stage's checks, with their symptoms' titles, and its answered files, alongside the ports and locations", () => {
    const roots = { repoRoot: REPO, installRoot: INSTALL };
    assert(areAbsolutePaths(roots));
    const clockFile = createRepoPath(CLOCK_FILE);
    assert(clockFile.outcome === "ok");
    const stage = {
      settings: SETTINGS,
      answered: [{ ruleSet: TOOL_RULE_SET, symptom: "claimed-type", file: clockFile.value }],
      tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      readVendoredChanges: () => VENDORED_CHANGES_WITHOUT_BASE,
      checks: [
        {
          name: "clock-sources",
          symptom: {
            ruleSet: TOOL_RULE_SET,
            name: "date-used-directly",
            title: "Date used directly",
          },
          engines: [WALKER],
        },
      ],
    } satisfies EngineStageRequest;
    const ports = {
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
      namedEngine: { load: vi.fn() },
    };

    const mapped = mapEngineStageToEnginesRequest({
      ports,
      locations: { ...roots, moduleExtension: ".ts" },
      stage,
    });

    expect(mapped).toEqual({
      ...stage,
      repoRoot: roots.repoRoot,
      installRoot: roots.installRoot,
      moduleExtension: ".ts",
      path: ports.path,
      modules: ports.modules,
      engine: ports.namedEngine,
    });
  });
});

describe("createCatalogueStages", () => {
  it("reads the settings through the settings sources it is handed, with only the file, path, directory and settings ports", () => {
    const catalogue = createReportCatalogue();
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const ports = {
      fileText: { ...NOTHING_PRESENT, write: vi.fn<FileTextPort["write"]>() },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      directory: {
        list: vi.fn<DirectoryPort["list"]>(),
        create: vi.fn<DirectoryPort["create"]>(),
      },
      settingsSourcesOf: vi.fn<SettingsSourcesOf>().mockReturnValue({
        settingsFile: vi.fn<SettingsSources["settingsFile"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "config-absent", repo: "/repo" },
        }),
        ruleSetRoot: vi.fn<SettingsSources["ruleSetRoot"]>(),
      }),
    };
    const stages = createCatalogueStages({
      ports,
      locations: {
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
        moduleExtension: ".js",
      },
    });

    const settings = stages.settings({
      ruleContent: {
        tool: createToolRuleSetInEffect({ tool: catalogue }),
        createRuleContent: vi.fn<ToolRuleContent["createRuleContent"]>(),
      },
    });

    expect(settings).toEqual({
      outcome: "failed",
      error: { context: "settings", failure: { kind: "config-absent", repo: "/repo" } },
    });
    expect(ports.settingsSourcesOf).toHaveBeenCalledExactlyOnceWith({
      fileText: ports.fileText,
      path: ports.path,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      moduleExtension: ".js",
    });
  });

  it("reads version 1's names beside the tool's catalogue", () => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");

    const catalogue = createCatalogueStages({
      ports: {
        fileText: {
          exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
          read: vi
            .fn<FileTextPort["read"]>()
            .mockReturnValueOnce({ outcome: "ok", value: '{ "version": 1, "clauses": [] }' }),
          write: vi.fn<FileTextPort["write"]>(),
        },
        directory: {
          list: vi.fn<DirectoryPort["list"]>(),
          create: vi.fn<DirectoryPort["create"]>(),
        },
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
        settingsSourcesOf: vi.fn<SettingsSourcesOf>(),
      },
      locations: {
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
        moduleExtension: ".ts",
      },
    }).catalogue();

    expect(catalogue).toEqual({
      outcome: "failed",
      error: {
        context: "catalogue",
        failure: {
          kind: "catalogue-not-read",
          path: "/install/rules",
          reason: {
            reason: "unreadable",
            failure: {
              kind: "file-malformed",
              path: "/install/src/infrastructure/upgrade/version-one-names/version-one-names.json",
              detail: {
                kind: "version-one-names",
                faults: [
                  { kind: "field-refused", path: ["recordKinds"], refusal: { kind: "missing" } },
                ],
              },
            },
          },
        },
      },
    });
  });
});

describe("createVersionTwoStages", () => {
  it("names Walker when its check fails over the tracked TypeScript file", async () => {
    const clockBinding = {
      engine: "walker",
      address: "date-used-directly#clock-sources",
      ruleSet: TOOL_RULE_SET,
      anchor: { kind: "file" },
      pieceRoot: "/install/pieces",
      settingValues: {},
      settings: {},
    } satisfies Omit<CheckBinding, "edition">;
    const roots = { repoRoot: REPO, installRoot: INSTALL };
    assert(areAbsolutePaths(roots));
    const paths = { ...STAGE_PATHS, clockFile: CLOCK_FILE };
    assert(areRepoPaths(paths));
    const { settingsFile, recordsFolder, clockFile } = paths;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const check = { name: "clock-sources", symptom: DATE_USED_DIRECTLY, engines: [WALKER] };
    const onOldNames = { kind: "pieces-on-old-names", pieces: [] } as const;
    const failure = { kind: "engine-failed", engine: "walker", failures: [onOldNames] } as const;
    const run = vi
      .fn<LoadedEngine["run"]>()
      .mockResolvedValue({ outcome: "failed", error: failure });
    const load = vi.fn<NamedEnginePort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { run, project: async () => ({ outcome: "ok", value: [] }) },
    });
    const ports = createVersionTwoPorts({ git: GIT_EMPTY, recordsFolder, settingsFile });
    const stages = createVersionTwoStages({
      settingsFile,
      ports: { ...ports, namedEngine: { load } },
      locations: { ...roots, moduleExtension: ".ts" },
    });

    const outcome = await stages.engines({
      settings: {
        ...SETTINGS,
        selection: { selected: [{ binding: { ...clockBinding, edition: firstEdition.value } }] },
      },
      answered: [],
      tree: { tracked: [clockFile], unchecked: [], declaredConfigRoots: [] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      readVendoredChanges: () => VENDORED_CHANGES_WITHOUT_BASE,
      checks: [check],
    });
    const [first, ...otherRuns] = run.mock.calls;
    assert.isDefined(first);
    const [handed] = first;

    expect({ outcome, otherRuns, checks: handed.checks, files: handed.files }).toEqual({
      outcome: {
        outcome: "failed",
        error: { context: "engines", failure },
      },
      otherRuns: [],
      checks: [check],
      files: ["src/clock.ts"],
    });
  });

  it("fails as a catalogue not read, absent, when the install holds nothing", () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const catalogue = createStages({
      recordsFolder: recordsFolder.value,
      git: GIT_EMPTY,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      settingsFile: settingsFile.value,
    }).catalogue();

    expect(catalogue).toEqual({
      outcome: "failed",
      error: {
        context: "catalogue",
        failure: {
          kind: "catalogue-not-read",
          path: "/install/rules",
          reason: { reason: "absent" },
        },
      },
    });
  });

  it("fails as config absent when the repository holds no hone.config.json", () => {
    const catalogue = createReportCatalogue();
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const settings = createStages({
      recordsFolder: recordsFolder.value,
      git: GIT_EMPTY,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      settingsFile: settingsFile.value,
    }).settings({
      ruleContent: {
        tool: createToolRuleSetInEffect({ tool: catalogue }),
        createRuleContent: vi.fn<ToolRuleContent["createRuleContent"]>(),
      },
    });

    expect(settings).toEqual({
      outcome: "failed",
      error: { context: "settings", failure: { kind: "config-absent", repo: "/repo" } },
    });
  });

  it("reads the settings through the settings sources it is handed, over the repository and install", () => {
    const catalogue = createReportCatalogue();
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const ports = createVersionTwoPorts({
      git: GIT_EMPTY,
      recordsFolder: recordsFolder.value,
      settingsFile: settingsFile.value,
    });
    const settingsSourcesOf = vi.fn<SettingsSourcesOf>().mockReturnValue({
      settingsFile: vi.fn<SettingsSources["settingsFile"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "config-absent", repo: "/repo" },
      }),
      ruleSetRoot: vi.fn<SettingsSources["ruleSetRoot"]>(),
    });
    const stages = createVersionTwoStages({
      settingsFile: settingsFile.value,
      ports: { ...ports, settingsSourcesOf },
      locations: {
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
        moduleExtension: ".ts",
      },
    });

    const settings = stages.settings({
      ruleContent: {
        tool: createToolRuleSetInEffect({ tool: catalogue }),
        createRuleContent: vi.fn<ToolRuleContent["createRuleContent"]>(),
      },
    });

    expect(settings).toEqual({
      outcome: "failed",
      error: { context: "settings", failure: { kind: "config-absent", repo: "/repo" } },
    });
    expect(settingsSourcesOf).toHaveBeenCalledExactlyOnceWith({
      fileText: ports.fileText,
      path: ports.path,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      moduleExtension: ".ts",
    });
  });

  it("settles the settings' content through the rule content it is handed", () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const ports = createVersionTwoPorts({
      git: GIT_EMPTY,
      recordsFolder: recordsFolder.value,
      settingsFile: settingsFile.value,
    });
    const settingsSourcesOf = vi.fn<SettingsSourcesOf>().mockReturnValue({
      settingsFile: vi.fn<SettingsSources["settingsFile"]>().mockReturnValue({
        outcome: "ok",
        value: {
          path: "/repo/hone.config.json",
          document: { version: 2, ruleSets: {}, checks: {} },
        },
      }),
      ruleSetRoot: vi.fn<SettingsSources["ruleSetRoot"]>(),
    });
    const stages = createVersionTwoStages({
      settingsFile: settingsFile.value,
      ports: { ...ports, settingsSourcesOf },
      locations: {
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
        moduleExtension: ".ts",
      },
    });

    const settings = stages.settings({
      ruleContent: {
        tool: createToolRuleSetInEffect({ tool: createReportCatalogue() }),
        createRuleContent: vi.fn<ToolRuleContent["createRuleContent"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "rule-sets-share-a-check",
            check: "loop-keyword#loops",
            ruleSets: ["hone", "acme"],
          },
        }),
      },
    });

    expect(settings).toEqual({
      outcome: "failed",
      error: {
        context: "rule-sets",
        failure: {
          kind: "rule-sets-share-a-check",
          check: "loop-keyword#loops",
          ruleSets: ["hone", "acme"],
        },
      },
    });
  });

  it("judges the records through the held records its source reads", () => {
    const catalogue = createReportCatalogue();
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }],
    });
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const heldFile = createRepoPath(CLAIMED_TYPE_PLACE);
    assert(heldFile.outcome === "ok");
    const documents = [{ file: heldFile.value, entries: [] }];
    const mapDocumentsToReading = vi
      .fn<HeldRecords["mapDocumentsToReading"]>()
      .mockReturnValue({ outcome: "ok", value: NOTHING_READ });
    const stages = createVersionTwoStages({
      settingsFile: settingsFile.value,
      ports: {
        ...createVersionTwoPorts({
          git: GIT_EMPTY,
          recordsFolder: recordsFolder.value,
          settingsFile: settingsFile.value,
        }),
        recordsSourceOf: () => ({
          read: () => ({
            outcome: "ok",
            value: {
              documents,
              mapDocumentsToReading,
              mapEditToWritten: vi.fn<HeldRecords["mapEditToWritten"]>(),
            },
          }),
          readAt: vi.fn(),
        }),
      },
      locations: {
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
        moduleExtension: ".ts",
      },
    });
    const reads = stages.reads({ base: { measured: "no", base: { state: "not-given" } } });

    stages.records({ content, recordsAtBase: reads.records });

    expect(mapDocumentsToReading).toHaveBeenCalledExactlyOnceWith({
      documents,
      content,
      base: { measured: "no", base: { state: "not-given" } },
    });
  });

  it("reads no records, and says no base revision was given, when the repository holds no hone-records folder and none was passed", () => {
    const catalogue = createReportCatalogue();
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }],
    });
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const stages = createStages({
      recordsFolder: recordsFolder.value,
      git: GIT_EMPTY,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      settingsFile: settingsFile.value,
    });
    const reads = stages.reads({ base: { measured: "no", base: { state: "not-given" } } });

    const records = stages.records({ content, recordsAtBase: reads.records });

    expect(records).toEqual({
      outcome: "ok",
      value: NOTHING_READ,
    });
  });

  it("reads the records at the commit the base names for its records", () => {
    const catalogue = createReportCatalogue();
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }],
    });
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const base: ResolvedBase = {
      measured: "yes",
      commit: baseCommit.value,
      provenance: "branch-point",
      target: "refs/remotes/origin/HEAD",
    };
    const ports = createVersionTwoPorts({
      git: GIT_EMPTY,
      recordsFolder: recordsFolder.value,
      settingsFile: settingsFile.value,
    });
    const pathsAt = vi.fn<GitTreePort["pathsAt"]>().mockReturnValue({ outcome: "ok", value: [] });
    const stages = createVersionTwoStages({
      settingsFile: settingsFile.value,
      ports: { ...ports, gitTree: { pathsAt } },
      locations: {
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
        moduleExtension: ".ts",
      },
    });

    const reads = stages.reads({ base });

    const records = stages.records({ content, recordsAtBase: reads.records });

    expect({ records, pathsAt: pathsAt.mock.calls }).toEqual({
      records: {
        outcome: "ok",
        value: {
          records: [],
          refused: [],
          notes: [],
          base: { measured: "yes", placements: [] },
        },
      },
      pathsAt: [[{ repoRoot: repoRoot.value, commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e" }]],
    });
  });

  it("fails as a git failure when git cannot list the tracked files", () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const failing = createGitListing({
      tracked: vi.fn<GitPort["trackedEntries"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "git-failed",
          command: "git ls-files",
          fault: { kind: "parser-text", parser: "git", text: "not a repository" },
        },
      }),
    });

    const tree = createStages({
      recordsFolder: recordsFolder.value,
      git: failing,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      settingsFile: settingsFile.value,
    }).tree({ settings: SETTINGS });

    expect(tree).toEqual({
      outcome: "failed",
      error: {
        context: "repository",
        failure: {
          kind: "git-failed",
          detail: {
            kind: "git-failed",
            command: "git ls-files",
            fault: { kind: "parser-text", parser: "git", text: "not a repository" },
          },
        },
      },
    });
  });

  it.each<{
    readonly key: "fixtures" | "vendored";
    readonly createSetting: (folder: RepoPath) => Partial<Conventions>;
  }>([
    {
      key: "fixtures",
      createSetting: () => ({ fixtures: [{ folders: ["."], names: ["testdata"] }] }),
    },
    {
      key: "vendored",
      createSetting: (folder) => ({
        vendored: [{ folder, outsideParty: "acme", version: "2.1.0" }],
      }),
    },
  ])(
    "holds a file in a folder declared under $key unchecked, out of the files the engines are given",
    ({ createSetting }) => {
      const repoRoot = createAbsoluteRoot(REPO);
      assert(repoRoot.outcome === "ok");
      const installRoot = createAbsoluteRoot(INSTALL);
      assert(installRoot.outcome === "ok");
      const settingsFile = createRepoPath("hone.config.json");
      assert(settingsFile.outcome === "ok");
      const recordsFolder = createRepoPath(RECORDS_FOLDER);
      assert(recordsFolder.outcome === "ok");
      const testdata = createRepoPath("src/testdata");
      assert(testdata.outcome === "ok");
      const orderFixture = createRepoPath("src/testdata/order.ts");
      assert(orderFixture.outcome === "ok");
      const listing = createGitListing({
        tracked: vi.fn<GitPort["trackedEntries"]>().mockReturnValue({
          outcome: "ok",
          value: [{ kind: "file", path: orderFixture.value }],
        }),
      });
      const settings: NamedSettingsReading = {
        ...SETTINGS,
        conventions: { ...DEFAULT_CONVENTIONS, ...createSetting(testdata.value) },
      };

      const tree = createStages({
        recordsFolder: recordsFolder.value,
        git: listing,
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
        settingsFile: settingsFile.value,
      }).tree({ settings });

      expect(tree).toEqual({
        outcome: "ok",
        value: {
          tree: { tracked: [], unchecked: [orderFixture.value], declaredConfigRoots: [] },
          unmatchedExcludes: [],
          unmatchedFixtures: [],
          nestedRepositories: [],
          fixtureFiles: [],
          vendoredFiles: [],
        },
      });
    },
  );

  it("lists the files git does not track, leaving out what the settings exclude or name as fixtures or vendored and the files Hone writes", () => {
    const roots = { repoRoot: REPO, installRoot: INSTALL };
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const paths = {
      settingsFile: "hone.config.json",
      recordsFolder: "hone-records",
      newFile: "src/new.ts",
      distFile: "dist/b.ts",
      orderFixture: "src/testdata/order.ts",
      sdkClient: "vendor/sdk/client.ts",
      webFile: "packages/web/x.ts",
      projection: "hone.eslint.d.mts",
      dist: "dist",
      web: "packages/web",
      sdk: "vendor/sdk",
    };
    assert(areRepoPaths(paths));
    const git: GitPort = {
      ...createGitListing({ tracked: vi.fn<GitPort["trackedEntries"]>() }),
      entriesNotInGit: vi.fn<GitPort["entriesNotInGit"]>().mockReturnValue({
        outcome: "ok",
        value: [
          { kind: "file", path: paths.newFile },
          { kind: "file", path: paths.distFile },
          { kind: "file", path: paths.orderFixture },
          { kind: "file", path: paths.sdkClient },
          { kind: "file", path: paths.webFile },
          { kind: "file", path: paths.projection },
          { kind: "unheld", name: "vendor/clone/" },
        ],
      }),
    };
    const settings: NamedSettingsReading = {
      ...SETTINGS,
      selection: { ...SETTINGS.selection, excluded: [paths.dist] },
      conventions: {
        ...DEFAULT_CONVENTIONS,
        fixtures: [{ folders: ["."], names: ["testdata"] }],
        vendored: [{ folder: paths.sdk, outsideParty: "acme", version: "2.1.0" }],
      },
    };

    const ports = createVersionTwoPorts({
      git,
      recordsFolder: paths.recordsFolder,
      settingsFile: paths.settingsFile,
    });
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");

    const notInGit = createVersionTwoStages({
      settingsFile: paths.settingsFile,
      ports: { ...ports, fileText: { ...ports.fileText, exists } },
      locations: { repoRoot, installRoot, moduleExtension: ".ts" },
    }).notInGit({
      settings,
      nestedRepositories: [paths.web],
      projectionOutputs: [paths.projection],
    });

    expect(notInGit).toEqual([
      { kind: "file", path: "src/new.ts" },
      { kind: "unheld", name: "vendor/clone/" },
    ]);
  });

  it("refuses a config root git tracks nothing under, naming the settings file it is handed", () => {
    const roots = { repoRoot: REPO, installRoot: INSTALL };
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const paths = {
      settingsFile: "config/hone.config.json",
      recordsFolder: RECORDS_FOLDER,
      gone: "packages/gone",
    };
    assert(areRepoPaths(paths));
    const { settingsFile, recordsFolder, gone } = paths;
    const settings: NamedSettingsReading = {
      ...SETTINGS,
      selection: { ...SETTINGS.selection, eslintConfigRoots: [gone] },
    };

    const tree = createStages({
      recordsFolder,
      git: GIT_EMPTY,
      repoRoot,
      installRoot,
      settingsFile,
    }).tree({ settings });

    expect(tree).toEqual({
      outcome: "failed",
      error: {
        context: "repository",
        failure: { kind: "config-root-untracked", root: gone, settingsFile },
      },
    });
  });

  it("refuses a casing folder git tracks nothing under, naming the settings file it is handed", () => {
    const roots = { repoRoot: REPO, installRoot: INSTALL };
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const paths = {
      settingsFile: "config/hone.config.json",
      recordsFolder: RECORDS_FOLDER,
      gone: "packages/gone",
    };
    assert(areRepoPaths(paths));
    const { settingsFile, recordsFolder, gone } = paths;
    const settings: NamedSettingsReading = {
      ...SETTINGS,
      conventions: {
        ...DEFAULT_CONVENTIONS,
        casing: [{ folders: [gone], files: ["PascalCase"] }],
      },
    };

    const tree = createStages({
      recordsFolder,
      git: GIT_EMPTY,
      repoRoot,
      installRoot,
      settingsFile,
    }).tree({ settings });

    expect(tree).toEqual({
      outcome: "failed",
      error: {
        context: "repository",
        failure: { kind: "convention-folder-untracked", key: "casing", folder: gone, settingsFile },
      },
    });
  });

  it("reads the landing of a debt pair through git at the commit the base measures changes from", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const cartFile = createRepoPath(CART_FILE);
    assert(cartFile.outcome === "ok");
    const basketFile = createRepoPath(BASKET_FILE);
    assert(basketFile.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const base: ResolvedBase = {
      measured: "yes",
      commit: baseCommit.value,
      provenance: "in-history",
    };
    const git = createGitListing({ tracked: vi.fn<GitPort["trackedEntries"]>() });
    vi.mocked(git.textInBase).mockReturnValue({
      outcome: "ok",
      value: { presence: "absent-from-base" },
    });
    const stages = createStages({
      git,
      recordsFolder: recordsFolder.value,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      settingsFile: settingsFile.value,
    });
    const reads = stages.reads({ base });
    const pair = {
      check: "claimed-type#unlisted-cast-site",
      file: cartFile.value,
      landingFile: basketFile.value,
      ruleSet: "hone",
    } as const;

    const landing = await reads.landing({ pairs: [pair], bindings: [], checks: [] });

    const asked = vi.mocked(git.textInBase).mock.calls;

    expect({ landing, asked }).toEqual({
      landing: [],
      asked: [
        [
          {
            repoRoot: repoRoot.value,
            commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
            file: "src/basket.ts",
          },
        ],
      ],
    });
  });

  it("asks git once for the renames since the commit the base measures changes from", () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const cart = createRepoPath(CART_FILE);
    assert(cart.outcome === "ok");
    const basket = createRepoPath(BASKET_FILE);
    assert(basket.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const base: ResolvedBase = {
      measured: "yes",
      commit: baseCommit.value,
      provenance: "branch-point",
      target: "refs/remotes/origin/HEAD",
    };
    const git = createGitListing({ tracked: vi.fn<GitPort["trackedEntries"]>() });
    vi.mocked(git.renamedSince).mockReturnValue({
      outcome: "ok",
      value: new Map([[cart.value, { basePath: basket.value, content: "unchanged" }]]),
    });
    const stages = createStages({
      git,
      recordsFolder: recordsFolder.value,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      settingsFile: settingsFile.value,
    });
    const reads = stages.reads({ base });

    const renamed = stages.renamed({ renamedSinceBase: reads.renamed });

    expect(renamed).toEqual({
      measured: "yes",
      renamed: new Map([[cart.value, { basePath: basket.value, content: "unchanged" }]]),
    });
    expect(git.renamedSince).toHaveBeenCalledExactlyOnceWith({
      repoRoot: repoRoot.value,
      since: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
    });
  });

  it("touches nothing when no record is debt, without asking git", () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const base: ResolvedBase = {
      measured: "yes",
      commit: baseCommit.value,
      provenance: "branch-point",
      target: "refs/remotes/origin/HEAD",
    };
    const git = createGitListing({ tracked: vi.fn<GitPort["trackedEntries"]>() });
    const records: RecordsReading = {
      records: [],
      refused: [],
      notes: [],
      base: { measured: "yes", placements: [] },
    };
    const stages = createStages({
      git,
      recordsFolder: recordsFolder.value,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      settingsFile: settingsFile.value,
    });
    const reads = stages.reads({ base });

    const touched = stages.touched({
      scope: { forfeiture: "this-run", measuring: "when-debt-held" },
      records,
      renamed: { measured: "yes", renamed: new Map() },
      changes: reads.changes,
      comparability: reads.comparability,
    });

    const changedSinceCalls = vi.mocked(git.changedSince).mock.calls;

    expect(touched).toEqual({ measured: "yes", paths: new Set() });
    expect(changedSinceCalls).toEqual([]);
  });

  it("measures the files changed since the base revision when a record is debt", () => {
    const roots = { repoRoot: REPO, installRoot: INSTALL };
    assert(areAbsolutePaths(roots));
    assert(areRepoPaths(CHANGE_PATHS));
    const { settingsFile, recordsFolder, debtPlace, changedFile } = CHANGE_PATHS;
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const base: ResolvedBase = {
      measured: "yes",
      commit: baseCommit.value,
      provenance: "branch-point",
      target: "refs/remotes/origin/HEAD",
    };
    const git = createGitListing({ tracked: vi.fn<GitPort["trackedEntries"]>() });
    vi.mocked(git.changedSince).mockReturnValue({ outcome: "ok", value: [changedFile] });
    vi.mocked(git.textInBase).mockReturnValue({
      outcome: "ok",
      value: { presence: "present-in-base", text: "{}" },
    });
    const records: RecordsReading = {
      records: [
        {
          place: { file: debtPlace, index: 0 },
          record: {
            kind: "debt",
            symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
            reach: WHOLE_SYMPTOM,
            file: changedFile,
            holding: { held: "stated" },
          },
        },
      ],
      refused: [],
      notes: [],
      base: { measured: "yes", placements: [] },
    };
    const stages = createStages({
      git,
      recordsFolder,
      repoRoot: roots.repoRoot,
      installRoot: roots.installRoot,
      settingsFile,
    });
    const reads = stages.reads({ base });

    const touched = stages.touched({
      scope: { forfeiture: "this-run", measuring: "when-debt-held" },
      records,
      renamed: { measured: "yes", renamed: new Map() },
      changes: reads.changes,
      comparability: reads.comparability,
    });

    expect(touched).toEqual({
      measured: "yes",
      paths: new Set([changedFile]),
    });
  });

  it("leaves forfeiture to a later change when the base holds no hone.config.json", () => {
    const roots = { repoRoot: REPO, installRoot: INSTALL };
    assert(areAbsolutePaths(roots));
    assert(areRepoPaths(CHANGE_PATHS));
    const { settingsFile, recordsFolder, debtPlace, changedFile } = CHANGE_PATHS;
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const base: ResolvedBase = {
      measured: "yes",
      commit: baseCommit.value,
      provenance: "branch-point",
      target: "refs/remotes/origin/HEAD",
    };
    const git = createGitListing({ tracked: vi.fn<GitPort["trackedEntries"]>() });
    vi.mocked(git.changedSince).mockReturnValue({ outcome: "ok", value: [changedFile] });
    vi.mocked(git.textInBase).mockReturnValue({
      outcome: "ok",
      value: { presence: "absent-from-base" },
    });
    const records: RecordsReading = {
      records: [
        {
          place: { file: debtPlace, index: 0 },
          record: {
            kind: "debt",
            symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
            reach: WHOLE_SYMPTOM,
            file: changedFile,
            holding: { held: "stated" },
          },
        },
      ],
      refused: [],
      notes: [],
      base: { measured: "yes", placements: [] },
    };
    const stages = createStages({
      git,
      recordsFolder,
      repoRoot: roots.repoRoot,
      installRoot: roots.installRoot,
      settingsFile,
    });
    const reads = stages.reads({ base });

    const touched = stages.touched({
      scope: { forfeiture: "this-run", measuring: "when-debt-held" },
      records,
      renamed: { measured: "yes", renamed: new Map() },
      changes: reads.changes,
      comparability: reads.comparability,
    });

    expect(touched).toEqual({ measured: "later-change" });
  });

  it("reads whether the base holds the settings file it is handed", () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const base: ResolvedBase = {
      measured: "yes",
      commit: baseCommit.value,
      provenance: "in-history",
    };
    const git = createGitListing({ tracked: vi.fn<GitPort["trackedEntries"]>() });
    vi.mocked(git.textInBase).mockReturnValue({
      outcome: "ok",
      value: { presence: "absent-from-base" },
    });
    const stages = createStages({
      git,
      recordsFolder: recordsFolder.value,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      settingsFile: settingsFile.value,
    });
    const reads = stages.reads({ base });

    const comparability = reads.comparability();
    const asked = vi.mocked(git.textInBase).mock.calls;

    expect({ comparability, asked }).toEqual({
      comparability: { comparable: "no", touched: { measured: "later-change" } },
      asked: [
        [
          {
            repoRoot: "/repo",
            commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
            file: "config/hone.config.json",
          },
        ],
      ],
    });
  });

  it("reads the folder versions the settings file at the base declares", () => {
    const paths = {
      settingsFile: "hone.config.json",
      recordsFolder: RECORDS_FOLDER,
      folder: "vendor/acme",
      file: "vendor/acme/a.ts",
    };
    assert(areRepoPaths(paths));
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const git = createGitListing({ tracked: vi.fn<GitPort["trackedEntries"]>() });
    vi.mocked(git.changedSince).mockReturnValue({ outcome: "ok", value: [paths.file] });
    vi.mocked(git.textInBase).mockReturnValue({
      outcome: "ok",
      value: {
        presence: "present-in-base",
        text: '{"vendored":[{"folder":"vendor/acme","outsideParty":"acme","version":"1.4.0"}]}',
      },
    });
    const stages = createStages({
      ...paths,
      git,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
    });
    const acme = { folder: paths.folder, outsideParty: "acme", version: "1.4.0" };
    const reads = stages.reads({
      base: { measured: "yes", commit: baseCommit.value, provenance: "in-history" },
    });

    const changes = reads.vendoredChanges({ vendored: [acme], excluded: [] });

    expect(changes).toEqual({
      measured: "yes",
      folders: [{ ...acme, since: "same-version", files: [paths.file] }],
    });
  });
});

describe("createChildMeasuredStagesOver", () => {
  it("builds the engines stage over the run's locations", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const engines = vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
      outcome: "failed",
      error: { context: "settings", failure: { kind: "config-absent", repo: repoRoot.value } },
    });
    const createEngines = vi
      .fn<
        (
          locations: VersionTwoLocations & { readonly path: PathPort },
        ) => VersionTwoStages["engines"]
      >()
      .mockReturnValue(engines);
    const ports = createVersionTwoPorts({
      git: GIT_EMPTY,
      recordsFolder: recordsFolder.value,
      settingsFile: settingsFile.value,
    });
    const childMeasuredStagesOver = createChildMeasuredStagesOver({
      settingsFile: settingsFile.value,
      createEngines,
    });
    const stages = childMeasuredStagesOver({
      ports,
      locations: {
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
        moduleExtension: ".ts",
      },
    });

    const runs = await stages.engines({
      settings: SETTINGS,
      answered: [],
      tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      readVendoredChanges: () => VENDORED_CHANGES_WITHOUT_BASE,
      checks: [],
    });

    expect(runs).toEqual({
      outcome: "failed",
      error: { context: "settings", failure: { kind: "config-absent", repo: repoRoot.value } },
    });
    expect(createEngines).toHaveBeenCalledExactlyOnceWith({
      path: ports.path,
      installRoot: installRoot.value,
      repoRoot: repoRoot.value,
      moduleExtension: ".ts",
    });
  });
  it("hands the settings file it is given to the reads of the stages it builds", () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const base: ResolvedBase = {
      measured: "yes",
      commit: baseCommit.value,
      provenance: "in-history",
    };
    const git = createGitListing({ tracked: vi.fn<GitPort["trackedEntries"]>() });
    vi.mocked(git.textInBase).mockReturnValue({
      outcome: "ok",
      value: { presence: "absent-from-base" },
    });
    const createEngines =
      vi.fn<
        (
          locations: VersionTwoLocations & { readonly path: PathPort },
        ) => VersionTwoStages["engines"]
      >();
    const childMeasuredStagesOver = createChildMeasuredStagesOver({
      settingsFile: settingsFile.value,
      createEngines,
    });
    const stages = childMeasuredStagesOver({
      ports: createVersionTwoPorts({
        git,
        recordsFolder: recordsFolder.value,
        settingsFile: settingsFile.value,
      }),
      locations: {
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
        moduleExtension: ".ts",
      },
    });
    const reads = stages.reads({ base });

    const comparability = reads.comparability();
    const asked = vi.mocked(git.textInBase).mock.calls;

    expect({ comparability, asked }).toEqual({
      comparability: { comparable: "no", touched: { measured: "later-change" } },
      asked: [
        [
          {
            repoRoot: "/repo",
            commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
            file: "config/hone.config.json",
          },
        ],
      ],
    });
  });
});
