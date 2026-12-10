import { assert, describe, expect, it, vi } from "vitest";

import type { BaseReads } from "../application/ports/base-reads.ts";
import type { CommandRequest } from "../application/ports/command-request.ts";
import type { DirectoryPort } from "../application/ports/file-system/directory-port.ts";
import type { FileRemovalPort } from "../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { GitCommitPort } from "../application/ports/git-commit-port.ts";
import type { GitPort, GitTreePort } from "../application/ports/git-port.ts";
import type { ModuleLoaderPort } from "../application/ports/host/module-loader-port.ts";
import type { ProcessPort } from "../application/ports/host/process-port.ts";
import type { RecordsReader } from "../application/ports/records/records-reader.ts";
import type { RecordsSourceOf } from "../application/ports/records/records-source-of.ts";
import type { SettingsSourcesOf } from "../application/ports/settings-sources.ts";
import type { NamedSettingsReading } from "../application/run/settings/read-settings.ts";
import type { VersionTwoStages } from "../application/run/version-two-run.ts";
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
import type { RecordsReading } from "../domain/records/hone-records/hone-record.ts";
import type { RunLoadFailure } from "../domain/report/run-load-failure.ts";
import { repoPathOf } from "../domain/repository/repo-path-of.ts";
import type { ClauseAddress } from "../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../domain/rule-set/create-clause-address.ts";
import type { ProjectedFile } from "../domain/runner/checks-run-report.ts";
import { DEFAULT_CONVENTIONS } from "../domain/settings/conventions.ts";
import { everyOk } from "../domain/settings/every-ok.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import { VERSION_TWO_PROJECT } from "./commands.ts";
import { commandOf } from "./composed-command.ts";
import type { VersionTwoRepositoryPorts } from "./version-two-repository.ts";
import type { StagesOver } from "./version-two-stages.ts";

const ranVersionTwoProject = (request: {
  readonly ports: Omit<VersionTwoRepositoryPorts, keyof CommandRequest> & {
    readonly fileRemoval?: FileRemovalPort;
  };
  readonly command: CommandRequest;
}) => {
  const handler = commandOf({
    tool: VERSION_TWO_PROJECT,
    ports: { fileRemoval: { remove: vi.fn() }, ...request.command, ...request.ports },
  });
  return handler({ ...request.command, remedyInvocation: "installed-hone" });
};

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
  symptom: DATE_USED_DIRECTLY,
  page: "date-used-directly/clock-sources.md",
  engines: [WALKER],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const TEST_BODY_CHECK = {
  name: "test-body",
  symptom: BRANCH_IN_A_TEST,
  page: "branch-in-a-test/test-body.md",
  engines: [WALKER],
  forms: ["branching-with-if"],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const CAST_CHECK = {
  name: "cast-expressions",
  symptom: CLAIMED_TYPE,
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
    { clause: addresses.clockSources, sight: { kind: "one-symptom", symptom: DATE_USED_DIRECTLY } },
    {
      clause: addresses.testBodyLogic,
      sight: {
        kind: "symptom-by-form",
        forms: [{ form: "branching-with-if", symptom: BRANCH_IN_A_TEST }],
      },
    },
    { clause: addresses.castExpressions, sight: { kind: "one-symptom", symptom: CLAIMED_TYPE } },
  ],
  checks: [
    { ...CLOCK_CHECK, clause: addresses.clockSources },
    { ...TEST_BODY_CHECK, clause: addresses.testBodyLogic },
    { ...CAST_CHECK, clause: addresses.castExpressions },
  ],
  namedBans: [{ outsideDependency: "lodash" }],
});

const FILE: ProjectedFile = {
  kind: "write",
  file: repoPathOf("hone.eslint.mjs"),
  text: "export default [];\n",
};

const SETTINGS: NamedSettingsReading = {
  available: [],
  selection: {
    selected: [],
    notAdopted: [],
    notRun: [],
    excluded: [],
    eslintConfigRoots: [],
  },
  runSettings: { reportOutput: "actionable", assessment: { forfeiture: "this-run" } },
  eslintConfigLookup: { lookup: "detected" },
  eslintProjectionKind: "mjs",
  target: undefined,
  conventions: DEFAULT_CONVENTIONS,
  notes: [],
};

const RECORDS: RecordsReading = {
  records: [],
  refused: [],
  notes: [],
  base: { measured: "yes", placements: [] },
};

const createProjectingStages = (request: {
  readonly catalogue: SymptomCatalogue;
  readonly projected: Awaited<ReturnType<VersionTwoStages["projections"]>>;
}): VersionTwoStages => ({
  catalogue: vi
    .fn<VersionTwoStages["catalogue"]>()
    .mockReturnValue({ outcome: "ok", value: request.catalogue }),
  settings: vi
    .fn<VersionTwoStages["settings"]>()
    .mockReturnValue({ outcome: "ok", value: SETTINGS }),
  base: vi
    .fn<VersionTwoStages["base"]>()
    .mockReturnValue({ outcome: "ok", value: { measured: "no", base: { state: "not-given" } } }),
  reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue({
    records: vi.fn<BaseReads["records"]>(),
    renamed: vi.fn<BaseReads["renamed"]>(),
    changes: vi.fn<BaseReads["changes"]>(),
    comparability: vi.fn<BaseReads["comparability"]>(),
    landing: vi.fn<BaseReads["landing"]>().mockResolvedValue([]),
  }),
  records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({ outcome: "ok", value: RECORDS }),
  tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
    outcome: "ok",
    value: {
      tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
      nestedRepositories: [],
      unmatchedExcludes: [],
    },
  }),
  engines: vi.fn<VersionTwoStages["engines"]>(),
  projections: vi.fn<VersionTwoStages["projections"]>().mockResolvedValue(request.projected),
  renamed: vi
    .fn<VersionTwoStages["renamed"]>()
    .mockReturnValue({ measured: "yes", renamed: new Map() }),
  touched: vi.fn<VersionTwoStages["touched"]>(),
});

const processWith = (request: { readonly arguments: readonly string[] }): ProcessPort => ({
  arguments: request.arguments,
  writeOut: vi.fn<ProcessPort["writeOut"]>(),
  writeError: vi.fn<ProcessPort["writeError"]>(),
  exitWith: vi.fn<ProcessPort["exitWith"]>(),
});

const ENTRY_URL = "file:///install/src/hone.ts";

const fileTextAbsent = (): FileTextPort => ({
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
  read: vi.fn<FileTextPort["read"]>(),
  write: vi.fn<FileTextPort["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
});

const fileTextHolding = (request: { readonly current: string }): FileTextPort => ({
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
  read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: request.current }),
  write: vi.fn<FileTextPort["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
});

const createCommandRequest = (request: {
  readonly process: ProcessPort;
  readonly moduleUrl: string;
  readonly fileText: FileTextPort;
}): CommandRequest => ({
  process: request.process,
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
  fileText: request.fileText,
  modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
  git: {
    trackedPaths: vi.fn<GitPort["trackedPaths"]>(),
    changedSince: vi.fn<GitPort["changedSince"]>(),
    textInBase: vi.fn<GitPort["textInBase"]>(),
    renamedSince: vi.fn<GitPort["renamedSince"]>(),
  },
  moduleUrl: request.moduleUrl,
});

const runCommand = async ({
  fileRemoval = { remove: vi.fn<FileRemovalPort["remove"]>() },
  ...request
}: {
  readonly arguments: readonly string[];
  readonly stagesOver: StagesOver;
  readonly moduleUrl: string;
  readonly fileText: FileTextPort;
  readonly fileRemoval?: FileRemovalPort;
}) => {
  const processPort = processWith({ arguments: request.arguments });
  const { fileText } = request;
  await ranVersionTwoProject({
    ports: {
      fileRemoval,
      namedEngine: { load: vi.fn() },
      gitCommit: {
        readCommit: vi.fn<GitCommitPort["readCommit"]>(),
        readMergeBase: vi.fn<GitCommitPort["readMergeBase"]>(),
      },
      gitTree: { pathsAt: vi.fn<GitTreePort["pathsAt"]>() },
      directory: {
        list: vi.fn<DirectoryPort["list"]>(),
        create: vi.fn<DirectoryPort["create"]>(),
      },
      recordsSourceOf: vi.fn<RecordsSourceOf>(),
      recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
      settingsSourcesOf: vi.fn<SettingsSourcesOf>(),
      stagesOver: request.stagesOver,
    },
    command: createCommandRequest({ process: processPort, moduleUrl: request.moduleUrl, fileText }),
  });
  return {
    writes: vi.mocked(processPort.writeOut).mock.calls,
    exits: vi.mocked(processPort.exitWith).mock.calls,
  };
};

const createProjectingStagesOver = (request: {
  readonly catalogue: SymptomCatalogue;
  readonly projected: Awaited<ReturnType<VersionTwoStages["projections"]>>;
}) => vi.fn<StagesOver>().mockReturnValue(createProjectingStages(request));

describe("versionTwoProjectCommandOf", () => {
  it("writes each file the engines project into the repository, prints it as written, and exits 0", async () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const fileText = fileTextAbsent();

    const ran = await runCommand({
      moduleUrl: ENTRY_URL,
      arguments: ["--repo", "/repo"],
      fileText,
      stagesOver: createProjectingStagesOver({
        catalogue,
        projected: { outcome: "ok", value: [FILE] },
      }),
    });

    expect({ ran, written: vi.mocked(fileText.write).mock.calls }).toEqual({
      ran: { writes: [[{ text: "hone.eslint.mjs written\n" }]], exits: [[{ code: 0 }]] },
      written: [[{ path: "/repo/hone.eslint.mjs", text: "export default [];\n" }]],
    });
  });

  it("removes a projection returned by the engine and reports the removal", async () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const remove = vi
      .fn<FileRemovalPort["remove"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });

    const ran = await runCommand({
      moduleUrl: ENTRY_URL,
      arguments: ["--repo", "/repo"],
      fileText: fileTextAbsent(),
      fileRemoval: { remove },
      stagesOver: createProjectingStagesOver({
        catalogue,
        projected: {
          outcome: "ok",
          value: [{ kind: "remove", file: repoPathOf("hone.eslint.ts") }],
        },
      }),
    });

    expect({ ran, removed: remove.mock.calls }).toEqual({
      ran: { writes: [[{ text: "hone.eslint.ts removed\n" }]], exits: [[{ code: 0 }]] },
      removed: [[{ path: "/repo/hone.eslint.ts" }]],
    });
  });

  it("prints a file already holding the projected text as unchanged, and writes nothing", async () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const fileText = fileTextHolding({ current: "export default [];\n" });

    const ran = await runCommand({
      moduleUrl: ENTRY_URL,
      arguments: ["--repo", "/repo"],
      fileText,
      stagesOver: createProjectingStagesOver({
        catalogue,
        projected: { outcome: "ok", value: [FILE] },
      }),
    });

    expect({ ran, written: vi.mocked(fileText.write).mock.calls }).toEqual({
      ran: { writes: [[{ text: "hone.eslint.mjs unchanged\n" }]], exits: [[{ code: 0 }]] },
      written: [],
    });
  });

  it("prints the file-unwritable line and exits 2 when a file cannot be written", async () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const fileText: FileTextPort = {
      ...fileTextAbsent(),
      write: vi.fn<FileTextPort["write"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "unwritable", path: "/repo/hone.eslint.mjs", detail: "ENOSPC" },
      }),
    };

    const ran = await runCommand({
      moduleUrl: ENTRY_URL,
      arguments: ["--repo", "/repo"],
      fileText,
      stagesOver: createProjectingStagesOver({
        catalogue,
        projected: { outcome: "ok", value: [FILE] },
      }),
    });

    expect(ran).toEqual({
      writes: [[{ text: "load failure: file-unwritable /repo/hone.eslint.mjs ENOSPC\n" }]],
      exits: [[{ code: 2 }]],
    });
  });

  it("prints nothing and exits 0 when no engine has a file to project", async () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });

    const ran = await runCommand({
      moduleUrl: ENTRY_URL,
      arguments: ["--repo", "/repo"],
      fileText: fileTextAbsent(),
      stagesOver: createProjectingStagesOver({
        catalogue,
        projected: { outcome: "ok", value: [] },
      }),
    });

    expect(ran).toEqual({ writes: [[{ text: "" }]], exits: [[{ code: 0 }]] });
  });

  it("builds the stages over the repository and the install the command runs from, with no base revision", async () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const stagesOver = createProjectingStagesOver({
      catalogue,
      projected: { outcome: "ok", value: [] },
    });

    await runCommand({
      moduleUrl: ENTRY_URL,
      arguments: ["--repo", "/repo"],
      fileText: fileTextAbsent(),
      stagesOver,
    });

    expect(stagesOver).toHaveBeenCalledWith(
      expect.objectContaining({
        locations: {
          repoRoot: "/repo",
          installRoot: "/install",
          moduleExtension: ".ts",
          baseRevision: undefined,
        },
      }),
    );
  });

  it("asks git to resolve no commit when the settings name a target", async () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const stages = createProjectingStages({ catalogue, projected: { outcome: "ok", value: [] } });
    const readCommit = vi.fn<GitCommitPort["readCommit"]>();
    const processPort = processWith({ arguments: ["--repo", "/repo"] });

    await ranVersionTwoProject({
      ports: {
        fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
        namedEngine: { load: vi.fn() },
        recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
        gitCommit: { readCommit, readMergeBase: vi.fn<GitCommitPort["readMergeBase"]>() },
        gitTree: { pathsAt: vi.fn<GitTreePort["pathsAt"]>() },
        directory: {
          list: vi.fn<DirectoryPort["list"]>(),
          create: vi.fn<DirectoryPort["create"]>(),
        },
        recordsSourceOf: vi.fn<RecordsSourceOf>(),
        settingsSourcesOf: vi.fn<SettingsSourcesOf>(),
        stagesOver: vi.fn<StagesOver>().mockReturnValue({
          ...stages,
          settings: vi
            .fn<VersionTwoStages["settings"]>()
            .mockReturnValue({ outcome: "ok", value: { ...SETTINGS, target: "origin/main" } }),
        }),
      },
      command: createCommandRequest({
        process: processPort,
        moduleUrl: ENTRY_URL,
        fileText: fileTextAbsent(),
      }),
    });

    expect({
      readCommit: readCommit.mock.calls,
      exits: vi.mocked(processPort.exitWith).mock.calls,
    }).toEqual({ readCommit: [], exits: [[{ code: 0 }]] });
  });

  it("prints the failure of the engine's runner and exits 2", async () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const failed: RunLoadFailure = {
      context: "engines",
      failure: {
        kind: "engine-failed",
        engine: "eslint",
        failure: { kind: "tool-failed", detail: "disk full" },
      },
    };

    const ran = await runCommand({
      moduleUrl: ENTRY_URL,
      arguments: ["--repo", "/repo"],
      fileText: fileTextAbsent(),
      stagesOver: createProjectingStagesOver({
        catalogue,
        projected: { outcome: "failed", error: failed },
      }),
    });

    expect(ran).toEqual({
      writes: [[{ text: "load failure: engine-failed eslint tool-failed disk full\n" }]],
      exits: [[{ code: 2 }]],
    });
  });

  it("prints the install-root-unresolvable line as it is, and exits 2, building no stages, when the command was not started from a file", async () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const stagesOver = createProjectingStagesOver({
      catalogue,
      projected: { outcome: "ok", value: [] },
    });

    const ran = await runCommand({
      moduleUrl: "https://example.com/tool-command.js",
      arguments: ["--repo", "/repo"],
      fileText: fileTextAbsent(),
      stagesOver,
    });

    expect(ran).toEqual({
      writes: [
        [
          {
            text: "load failure: install-root-unresolvable https://example.com/tool-command.js the text is not a file: URL\n",
          },
        ],
      ],
      exits: [[{ code: 2 }]],
    });
    expect(stagesOver).not.toHaveBeenCalled();
  });

  it("prints an arguments-invalid line, exits 2 and builds no stages when the arguments are not readable", async () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const stagesOver = createProjectingStagesOver({
      catalogue,
      projected: { outcome: "ok", value: [] },
    });

    const ran = await runCommand({
      moduleUrl: ENTRY_URL,
      arguments: ["--repo"],
      fileText: fileTextAbsent(),
      stagesOver,
    });

    expect(ran).toEqual({
      writes: [
        [{ text: "load failure: arguments-invalid --repo needs a value, as in --repo <dir>\n" }],
      ],
      exits: [[{ code: 2 }]],
    });
    expect(stagesOver).not.toHaveBeenCalled();
  });
});
