import { assert, describe, expect, it, vi } from "vitest";

import type { LoadedEngine, NamedEnginePort } from "../application/ports/engine/engine-port.ts";
import type { DirectoryPort } from "../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { GitCommitPort } from "../application/ports/git-commit-port.ts";
import type { GitPort, GitTreePort } from "../application/ports/git-port.ts";
import type { ModuleLoaderPort } from "../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../application/ports/host/path-port.ts";
import type { RecordsReader } from "../application/ports/records/records-reader.ts";
import type { SettingsSources, SettingsSourcesOf } from "../application/ports/settings-sources.ts";
import type { NamedSettingsReading } from "../application/run/settings/read-settings.ts";
import type { EngineStageRequest, VersionTwoStages } from "../application/run/version-two-run.ts";
import type {
  Case,
  Check,
  Engine,
  Pointed,
  Principle,
  Recipe,
  RecordKind,
  Rule,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../domain/language-layer/symptom-catalogue.ts";
import type { RecordsReading, SymptomReach } from "../domain/records/hone-records/hone-record.ts";
import type { AbsolutePath } from "../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../domain/repository/absolute-path.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../domain/repository/changed-files.ts";
import { createCommit } from "../domain/repository/commit.ts";
import { repoPathOf } from "../domain/repository/repo-path-of.ts";
import type { RepoPath } from "../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../domain/repository/repo-path.ts";
import type { ResolvedBase } from "../domain/repository/resolved-base.ts";
import type { ClauseAddress } from "../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../domain/rule-set/create-clause-address.ts";
import { createEdition } from "../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../domain/runner/check-binding.ts";
import { DEFAULT_CONVENTIONS } from "../domain/settings/conventions.ts";
import { everyOk } from "../domain/settings/every-ok.ts";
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
} satisfies Omit<Check, "clause">;

const TEST_BODY_CHECK = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" },
  page: "branch-in-a-test/test-body.md",
  engines: [WALKER],
  forms: ["branching-with-if"],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const CAST_CHECK = {
  name: "cast-expressions",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  page: "claimed-type/cast-expressions.md",
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const createReportCatalogue = (addresses: {
  readonly clockSources: ClauseAddress;
  readonly testBodyLogic: ClauseAddress;
  readonly castExpressions: ClauseAddress;
}): SymptomCatalogue => ({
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
  clauses: [
    {
      clause: addresses.clockSources,
      sight: {
        kind: "one-symptom",
        symptom: { ruleSet: TOOL_RULE_SET, name: "date-used-directly" },
      },
    },
    {
      clause: addresses.testBodyLogic,
      sight: {
        kind: "symptom-by-form",
        forms: [
          {
            form: "branching-with-if",
            symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" },
          },
        ],
      },
    },
    {
      clause: addresses.castExpressions,
      sight: { kind: "one-symptom", symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" } },
    },
  ],
  checks: [
    { ...CLOCK_CHECK, clause: addresses.clockSources },
    { ...TEST_BODY_CHECK, clause: addresses.testBodyLogic },
    { ...CAST_CHECK, clause: addresses.castExpressions },
  ],
  namedBans: [{ outsideDependency: "lodash" }],
});

const REPO = "/repo";

const INSTALL = "/install";

const ROOTS = [REPO, INSTALL] as const;

const NOTHING_PRESENT: Pick<FileTextPort, "exists" | "read"> = {
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
  read: vi.fn<FileTextPort["read"]>().mockReturnValue({
    outcome: "failed",
    error: {
      kind: "unreadable",
      path: "/install/src/infrastructure/disciplines-file/version-one-names.json",
      detail: "ENOENT",
    },
  }),
};

const createGitListing = (request: { readonly tracked: GitPort["trackedPaths"] }): GitPort => ({
  trackedPaths: request.tracked,
  changedSince: vi.fn<GitPort["changedSince"]>().mockReturnValue({ outcome: "ok", value: [] }),
  textInBase: vi.fn<GitPort["textInBase"]>(),
  renamedSince: vi
    .fn<GitPort["renamedSince"]>()
    .mockReturnValue({ outcome: "ok", value: new Map() }),
});

const createVersionTwoPorts = (request: { readonly git: GitPort }): VersionTwoPorts => {
  const recordsFolder = repoPathOf("hone-records");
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
    recordsSourceOf: (request) => createRecordsFolder({ ...request, recordsFolder }),
    recordsReader: createRecordsReader({ recordsFolder }),
    settingsSourcesOf: createSettingsSources,
  };
};

const GIT_LISTING_NOTHING = createGitListing({
  tracked: vi.fn<GitPort["trackedPaths"]>().mockReturnValue({ outcome: "ok", value: [] }),
});

const createStages = (request: {
  readonly git: GitPort;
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
  notes: [],
};

const REPORT_CLAUSES = [
  "CD-17#clock-sources",
  "CD-27#test-body-logic",
  "CD-2#cast-expressions",
] as const;

describe("mapEngineStageToEnginesRequest", () => {
  it("hands the engines the stage's checks, with their symptoms' titles, and the files its records answer, alongside the ports and locations", () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const stage = {
      settings: SETTINGS,
      records: {
        records: [
          {
            place: { file: repoPathOf("hone-records/debt/claimed-type.json"), index: 0 },
            record: {
              kind: "debt",
              symptom: CLAIMED_TYPE,
              reach: WHOLE_SYMPTOM,
              file: repoPathOf("src/clock.ts"),
              holding: { held: "stated" },
            },
          },
        ],
      },
      tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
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
      locations: { repoRoot, installRoot, moduleExtension: ".ts" },
      stage,
    });

    expect(mapped).toEqual({
      ...stage,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      path: ports.path,
      modules: ports.modules,
      engine: ports.namedEngine,
      answered: [
        { ruleSet: TOOL_RULE_SET, symptom: "claimed-type", file: repoPathOf("src/clock.ts") },
      ],
    });
  });
});

describe("createCatalogueStages", () => {
  it("reads the settings through the settings sources it is handed, with only the file, path, directory and settings ports", () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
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
          error: { kind: "selection-absent", repo: "/repo" },
        }),
        ruleSetRoot: vi.fn<SettingsSources["ruleSetRoot"]>(),
        catalogue: vi.fn<SettingsSources["catalogue"]>(),
      }),
    };
    const stages = createCatalogueStages({
      ports,
      locations: { repoRoot, installRoot, moduleExtension: ".js" },
    });

    const settings = stages.settings({ catalogue });

    expect(settings).toEqual({
      outcome: "failed",
      error: { context: "shared", failure: { kind: "config-absent", repo: "/repo" } },
    });
    expect(ports.settingsSourcesOf).toHaveBeenCalledExactlyOnceWith({
      fileText: ports.fileText,
      directory: ports.directory,
      path: ports.path,
      repoRoot,
      installRoot,
      moduleExtension: ".js",
      toolRecordKinds: catalogue.recordKinds,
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
      checkSettings: {},
      settings: {},
    } satisfies Omit<CheckBinding, "edition">;
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const failure = { kind: "tool-failed", detail: "stopped" } as const;
    const run = vi.fn<LoadedEngine["run"]>().mockResolvedValue({
      outcome: "failed",
      error: { kind: "runner-failed", mechanism: "walker", failure },
    });
    const load = vi.fn<NamedEnginePort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { run, project: async () => ({ outcome: "ok", value: [] }) },
    });
    const stages = createVersionTwoStages({
      settingsFile: settingsFile.value,
      ports: { ...createVersionTwoPorts({ git: GIT_LISTING_NOTHING }), namedEngine: { load } },
      locations: { repoRoot, installRoot, moduleExtension: ".ts" },
    });

    const outcome = await stages.engines({
      settings: {
        selection: { selected: [{ binding: { ...clockBinding, edition: firstEdition.value } }] },
        eslintConfigLookup: { lookup: "detected" },
        eslintProjectionKind: "mjs",
        conventions: DEFAULT_CONVENTIONS,
      },
      records: { records: [] },
      tree: { tracked: [repoPathOf("src/clock.ts")], unchecked: [], declaredConfigRoots: [] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      checks: [{ name: "clock-sources", symptom: DATE_USED_DIRECTLY, engines: [WALKER] }],
    });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        context: "engines",
        failure: { kind: "engine-failed", engine: "walker", failure },
      },
    });
    expect(run.mock.calls).toMatchObject([
      [{ checks: [{ name: "clock-sources" }], files: ["src/clock.ts"] }],
    ]);
  });

  it("fails as a catalogue not read, absent, when the install holds nothing", () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");

    const catalogue = createStages({
      git: GIT_LISTING_NOTHING,
      repoRoot,
      installRoot,
      settingsFile: settingsFile.value,
    }).catalogue();

    expect(catalogue).toEqual({
      outcome: "failed",
      error: {
        context: "shared",
        failure: {
          kind: "catalogue-not-read",
          path: "/install/rules",
          reason: { reason: "absent" },
        },
      },
    });
  });

  it("fails as config absent when the repository holds no hone.config.json", () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");

    const settings = createStages({
      git: GIT_LISTING_NOTHING,
      repoRoot,
      installRoot,
      settingsFile: settingsFile.value,
    }).settings({
      catalogue,
    });

    expect(settings).toEqual({
      outcome: "failed",
      error: { context: "shared", failure: { kind: "config-absent", repo: "/repo" } },
    });
  });

  it("reads the settings through the settings sources it is handed, over the repository and install", () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const ports = createVersionTwoPorts({ git: GIT_LISTING_NOTHING });
    const settingsSourcesOf = vi.fn<SettingsSourcesOf>().mockReturnValue({
      settingsFile: vi.fn<SettingsSources["settingsFile"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "selection-absent", repo: "/repo" },
      }),
      ruleSetRoot: vi.fn<SettingsSources["ruleSetRoot"]>(),
      catalogue: vi.fn<SettingsSources["catalogue"]>(),
    });
    const stages = createVersionTwoStages({
      settingsFile: settingsFile.value,
      ports: { ...ports, settingsSourcesOf },
      locations: {
        repoRoot,
        installRoot,
        moduleExtension: ".ts",
      },
    });

    const settings = stages.settings({ catalogue });

    expect(settings).toEqual({
      outcome: "failed",
      error: { context: "shared", failure: { kind: "config-absent", repo: "/repo" } },
    });
    expect(settingsSourcesOf).toHaveBeenCalledExactlyOnceWith({
      fileText: ports.fileText,
      directory: ports.directory,
      path: ports.path,
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      toolRecordKinds: catalogue.recordKinds,
    });
  });

  it("judges the records through the records reader it is handed", () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const recordsReadingOf = vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
      outcome: "ok",
      value: {
        records: [],
        refused: [],
        notes: [],
        base: { measured: "no", base: { state: "not-given" } },
      },
    });
    const stages = createVersionTwoStages({
      settingsFile: settingsFile.value,
      ports: {
        ...createVersionTwoPorts({ git: GIT_LISTING_NOTHING }),
        recordsReader: { recordsReadingOf },
      },
      locations: { repoRoot, installRoot, moduleExtension: ".ts" },
    });
    const reads = stages.reads({ base: { measured: "no", base: { state: "not-given" } } });

    stages.records({ catalogue, recordsAtBase: reads.records });

    expect(recordsReadingOf).toHaveBeenCalledExactlyOnceWith({
      documents: [],
      catalogue,
      base: { measured: "no", base: { state: "not-given" } },
    });
  });

  it("reads no records, and says no base revision was given, when the repository holds no hone-records folder and none was passed", () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const stages = createStages({
      git: GIT_LISTING_NOTHING,
      repoRoot,
      installRoot,
      settingsFile: settingsFile.value,
    });
    const reads = stages.reads({ base: { measured: "no", base: { state: "not-given" } } });

    const records = stages.records({ catalogue, recordsAtBase: reads.records });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        records: [],
        refused: [],
        notes: [],
        base: { measured: "no", base: { state: "not-given" } },
      },
    });
  });

  it("reads the records at the commit the base names for its records", () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const base: ResolvedBase = {
      measured: "yes",
      commit: baseCommit.value,
      provenance: "branch-point",
      target: "refs/remotes/origin/HEAD",
    };
    const ports = createVersionTwoPorts({ git: GIT_LISTING_NOTHING });
    const pathsAt = vi.fn<GitTreePort["pathsAt"]>().mockReturnValue({ outcome: "ok", value: [] });
    const stages = createVersionTwoStages({
      settingsFile: settingsFile.value,
      ports: { ...ports, gitTree: { pathsAt } },
      locations: { repoRoot, installRoot, moduleExtension: ".ts" },
    });

    const reads = stages.reads({ base });

    const records = stages.records({ catalogue, recordsAtBase: reads.records });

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
      pathsAt: [[{ repoRoot, commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e" }]],
    });
  });

  it("fails as a git failure when git cannot list the tracked files", () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const failing = createGitListing({
      tracked: vi.fn<GitPort["trackedPaths"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "git-failed", command: "git ls-files", detail: "not a repository" },
      }),
    });

    const tree = createStages({
      git: failing,
      repoRoot,
      installRoot,
      settingsFile: settingsFile.value,
    }).tree({ settings: SETTINGS });

    expect(tree).toEqual({
      outcome: "failed",
      error: {
        context: "shared",
        failure: { kind: "git-failed", detail: "git ls-files: not a repository" },
      },
    });
  });

  it("reads the landing of a debt pair through git at the commit the base measures changes from", async () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const base: ResolvedBase = {
      measured: "yes",
      commit: baseCommit.value,
      provenance: "in-history",
    };
    const git = createGitListing({ tracked: vi.fn<GitPort["trackedPaths"]>() });
    vi.mocked(git.textInBase).mockReturnValue({
      outcome: "ok",
      value: { presence: "absent-from-base" },
    });
    const stages = createStages({ git, repoRoot, installRoot, settingsFile: settingsFile.value });
    const reads = stages.reads({ base });
    const pair = {
      check: "claimed-type#unlisted-cast-site",
      file: repoPathOf("src/cart.ts"),
      landingFile: repoPathOf("src/basket.ts"),
      ruleSet: "hone",
    } as const;

    const landing = await reads.landing({ pairs: [pair], bindings: [], checks: [] });

    expect({ landing, asked: vi.mocked(git.textInBase).mock.calls }).toEqual({
      landing: [],
      asked: [
        [{ repoRoot, commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e", file: "src/basket.ts" }],
      ],
    });
  });

  it("asks git once for the renames since the commit the base measures changes from", () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const base: ResolvedBase = {
      measured: "yes",
      commit: baseCommit.value,
      provenance: "branch-point",
      target: "refs/remotes/origin/HEAD",
    };
    const git = createGitListing({ tracked: vi.fn<GitPort["trackedPaths"]>() });
    vi.mocked(git.renamedSince).mockReturnValue({
      outcome: "ok",
      value: new Map([
        [
          repoPathOf("src/cart.ts"),
          { basePath: repoPathOf("src/basket.ts"), content: "unchanged" },
        ],
      ]),
    });
    const stages = createStages({ git, repoRoot, installRoot, settingsFile: settingsFile.value });
    const reads = stages.reads({ base });

    const renamed = stages.renamed({ renamedSinceBase: reads.renamed });

    expect(renamed).toEqual({
      measured: "yes",
      renamed: new Map([
        [
          repoPathOf("src/cart.ts"),
          { basePath: repoPathOf("src/basket.ts"), content: "unchanged" },
        ],
      ]),
    });
    expect(git.renamedSince).toHaveBeenCalledExactlyOnceWith({
      repoRoot,
      since: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
    });
  });

  it("touches nothing when no record is debt, without asking git", () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const base: ResolvedBase = {
      measured: "yes",
      commit: baseCommit.value,
      provenance: "branch-point",
      target: "refs/remotes/origin/HEAD",
    };
    const git = createGitListing({ tracked: vi.fn<GitPort["trackedPaths"]>() });
    const records: RecordsReading = {
      records: [],
      refused: [],
      notes: [],
      base: { measured: "yes", placements: [] },
    };
    const stages = createStages({ git, repoRoot, installRoot, settingsFile: settingsFile.value });
    const reads = stages.reads({ base });

    const touched = stages.touched({
      scope: { forfeiture: "this-run", measuring: "when-debt-held" },
      records,
      renamed: { measured: "yes", renamed: new Map() },
      changes: reads.changes,
      comparability: reads.comparability,
    });

    expect(touched).toEqual({ measured: "yes", paths: new Set() });
    expect(vi.mocked(git.changedSince).mock.calls).toEqual([]);
  });

  it("measures the files changed since the base revision when a record is debt", () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const base: ResolvedBase = {
      measured: "yes",
      commit: baseCommit.value,
      provenance: "branch-point",
      target: "refs/remotes/origin/HEAD",
    };
    const git = createGitListing({ tracked: vi.fn<GitPort["trackedPaths"]>() });
    vi.mocked(git.changedSince).mockReturnValue({ outcome: "ok", value: [repoPathOf("src/a.ts")] });
    vi.mocked(git.textInBase).mockReturnValue({
      outcome: "ok",
      value: { presence: "present-in-base", text: "{}" },
    });
    const records: RecordsReading = {
      records: [
        {
          place: { file: repoPathOf("hone-records/debt/claimed-type.json"), index: 0 },
          record: {
            kind: "debt",
            symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
            reach: WHOLE_SYMPTOM,
            file: repoPathOf("src/a.ts"),
            holding: { held: "stated" },
          },
        },
      ],
      refused: [],
      notes: [],
      base: { measured: "yes", placements: [] },
    };
    const stages = createStages({ git, repoRoot, installRoot, settingsFile: settingsFile.value });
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
      paths: new Set([repoPathOf("src/a.ts")]),
    });
  });

  it("leaves forfeiture to a later change when the base holds no hone.config.json", () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const base: ResolvedBase = {
      measured: "yes",
      commit: baseCommit.value,
      provenance: "branch-point",
      target: "refs/remotes/origin/HEAD",
    };
    const git = createGitListing({ tracked: vi.fn<GitPort["trackedPaths"]>() });
    vi.mocked(git.changedSince).mockReturnValue({ outcome: "ok", value: [repoPathOf("src/a.ts")] });
    vi.mocked(git.textInBase).mockReturnValue({
      outcome: "ok",
      value: { presence: "absent-from-base" },
    });
    const records: RecordsReading = {
      records: [
        {
          place: { file: repoPathOf("hone-records/debt/claimed-type.json"), index: 0 },
          record: {
            kind: "debt",
            symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
            reach: WHOLE_SYMPTOM,
            file: repoPathOf("src/a.ts"),
            holding: { held: "stated" },
          },
        },
      ],
      refused: [],
      notes: [],
      base: { measured: "yes", placements: [] },
    };
    const stages = createStages({ git, repoRoot, installRoot, settingsFile: settingsFile.value });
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
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");
    const base: ResolvedBase = {
      measured: "yes",
      commit: baseCommit.value,
      provenance: "in-history",
    };
    const git = createGitListing({ tracked: vi.fn<GitPort["trackedPaths"]>() });
    vi.mocked(git.textInBase).mockReturnValue({
      outcome: "ok",
      value: { presence: "absent-from-base" },
    });
    const stages = createStages({ git, repoRoot, installRoot, settingsFile: settingsFile.value });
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

describe("createChildMeasuredStagesOver", () => {
  it("builds the engines stage over the run's locations", async () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const engines = vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
      outcome: "failed",
      error: { context: "shared", failure: { kind: "config-absent", repo: repoRoot } },
    });
    const createEngines = vi
      .fn<
        (
          locations: VersionTwoLocations & { readonly path: PathPort },
        ) => VersionTwoStages["engines"]
      >()
      .mockReturnValue(engines);
    const ports = createVersionTwoPorts({ git: GIT_LISTING_NOTHING });
    const childMeasuredStagesOver = createChildMeasuredStagesOver({
      settingsFile: settingsFile.value,
      createEngines,
    });
    const stages = childMeasuredStagesOver({
      ports,
      locations: {
        repoRoot,
        installRoot,
        moduleExtension: ".ts",
      },
    });

    const runs = await stages.engines({
      settings: SETTINGS,
      records: { records: [] },
      tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      checks: [],
    });

    expect(runs).toEqual({
      outcome: "failed",
      error: { context: "shared", failure: { kind: "config-absent", repo: repoRoot } },
    });
    expect(createEngines).toHaveBeenCalledExactlyOnceWith({
      path: ports.path,
      installRoot,
      repoRoot,
      moduleExtension: ".ts",
    });
  });
  it("hands the settings file it is given to the reads of the stages it builds", () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");
    const base: ResolvedBase = {
      measured: "yes",
      commit: baseCommit.value,
      provenance: "in-history",
    };
    const git = createGitListing({ tracked: vi.fn<GitPort["trackedPaths"]>() });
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
      ports: createVersionTwoPorts({ git }),
      locations: { repoRoot, installRoot, moduleExtension: ".ts" },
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
