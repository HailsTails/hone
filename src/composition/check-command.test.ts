import { assert, describe, expect, it, vi } from "vitest";

import type { BaseReads } from "../application/ports/base-reads.ts";
import type { CommandRequest } from "../application/ports/command-request.ts";
import type { NamedEngineRun } from "../application/ports/engine/engine-run.ts";
import type { DirectoryPort } from "../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { GitCommitPort } from "../application/ports/git-commit-port.ts";
import type { GitPort, GitPrePushPort, GitTreePort } from "../application/ports/git-port.ts";
import type { ModuleLoaderPort } from "../application/ports/host/module-loader-port.ts";
import type { ProcessPort } from "../application/ports/host/process-port.ts";
import type { ExceptionRepositoryOf } from "../application/ports/records/exception-repository.ts";
import type { RecordsReader } from "../application/ports/records/records-reader.ts";
import type { RecordsSourceOf } from "../application/ports/records/records-source-of.ts";
import type { SettingsSourcesOf } from "../application/ports/settings-sources.ts";
import type { NamedSettingsReading } from "../application/run/settings/read-settings.ts";
import type { VersionTwoStages } from "../application/run/version-two-run.ts";
import {
  createCheckEngines,
  createRuleContent,
  type HeldCheck,
} from "../domain/language-layer/rule-content.ts";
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
import { createFindingCounts } from "../domain/records/answering/finding-counts.ts";
import type { RecordsReading } from "../domain/records/hone-records/hone-record.ts";
import type { RunLoadFailure } from "../domain/report/run-load-failure.ts";
import type { RunReport } from "../domain/report/run-report.ts";
import { createAbsoluteRoot } from "../domain/repository/absolute-path.ts";
import { createCommit } from "../domain/repository/commit.ts";
import type { RepoPath } from "../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../domain/rule-set/clause-address.ts";
import type { BoundCheckMeasurement } from "../domain/runner/check-observations.ts";
import { DEFAULT_CONVENTIONS } from "../domain/settings/conventions.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import {
  createVersionTwoCheck,
  VERSION_TWO_CHECK,
  mapCheckRunToReportRequest,
} from "./check-command.ts";
import { createCommandHandler } from "./composed-command.ts";
import type { ToolInvocation } from "./tool-ports.ts";
import type { VersionTwoRepositoryPorts } from "./version-two-repository.ts";
import type { RepositoryStages, StagesOver } from "./version-two-stages.ts";

const runVersionTwoCheck = (request: {
  readonly ports: Omit<VersionTwoRepositoryPorts, keyof CommandRequest>;
  readonly command: CommandRequest & ToolInvocation;
}) => {
  const handler = createCommandHandler({
    tool: VERSION_TWO_CHECK,
    ports: { ...request.command, ...request.ports },
  });
  return handler(request.command);
};

const ESLINT = "eslint" as const;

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
  sourceFile: "/install/rules/typescript/symptoms/date-used-directly.md",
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
  sourceFile: "/install/rules/typescript/symptoms/branch-in-a-test.md",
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
  sourceFile: "/install/rules/typescript/symptoms/claimed-type.md",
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

const FILE_A = "src/a.ts";

const DEBT_PLACE = "hone-records/debt/claimed-type.json";

const SETTINGS: Omit<NamedSettingsReading, "content"> = {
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

const CLEAN_RUN: NamedEngineRun = {
  mechanism: ESLINT,
  hits: [],
  nativeExceptions: [],
  coverableKinds: [],
  projection: "current",
  coverage: { kind: "scoped", candidateFiles: [], inapplicable: [] },
  comparedOutputs: [],
  slices: [],
  measured: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
};

const createStubStages = ({
  reportCatalogue,
  ...request
}: Partial<RepositoryStages> & {
  readonly reportCatalogue: SymptomCatalogue;
}): RepositoryStages => ({
  catalogue: vi
    .fn<VersionTwoStages["catalogue"]>()
    .mockReturnValue({ outcome: "ok", value: reportCatalogue }),
  settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
    outcome: "ok",
    value: {
      ...SETTINGS,
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: reportCatalogue }],
      }),
    },
  }),
  reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue({
    records: vi.fn<BaseReads["records"]>(),
    renamed: vi.fn<BaseReads["renamed"]>(),
    changes: vi.fn<BaseReads["changes"]>(),
    comparability: vi.fn<BaseReads["comparability"]>(),
    changedFiles: vi.fn<BaseReads["changedFiles"]>(),
    landing: vi.fn<BaseReads["landing"]>().mockResolvedValue([]),
  }),
  records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({ outcome: "ok", value: RECORDS }),
  notInGit: () => [],
  tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
    outcome: "ok",
    value: {
      tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
      nestedRepositories: [],
      unmatchedExcludes: [],
      unmatchedFixtures: [],
      fixtureFiles: [],
    },
  }),
  engines: vi
    .fn<VersionTwoStages["engines"]>()
    .mockResolvedValue({ outcome: "ok", value: [CLEAN_RUN] }),
  projections: vi.fn<VersionTwoStages["projections"]>(),
  renamed: vi
    .fn<VersionTwoStages["renamed"]>()
    .mockReturnValue({ measured: "yes", renamed: new Map() }),
  touched: vi
    .fn<VersionTwoStages["touched"]>()
    .mockReturnValue({ measured: "yes", paths: new Set() }),
  ...request,
});

const processWith = (request: { readonly arguments: readonly string[] }): ProcessPort => ({
  arguments: request.arguments,
  writeOut: vi.fn<ProcessPort["writeOut"]>(),
  writeError: vi.fn<ProcessPort["writeError"]>(),
  exitWith: vi.fn<ProcessPort["exitWith"]>(),
});

const ENTRY_URL = "file:///install/src/hone.ts";

const createCommandRequest = (request: {
  readonly process: ProcessPort;
  readonly moduleUrl: string;
}): CommandRequest &
  ToolInvocation & { readonly exceptionRepositoryOf: ExceptionRepositoryOf } => ({
  process: request.process,
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
  fileText: {
    exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
    read: vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "unreadable", path: "/repo/package.json", detail: "absent" },
    }),
    write: vi.fn<FileTextPort["write"]>(),
  },
  modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
  git: {
    trackedEntries: vi.fn<GitPort["trackedEntries"]>(),
    entriesNotInGit: vi.fn().mockReturnValue({ outcome: "ok", value: [] }),
    changedSince: vi.fn<GitPort["changedSince"]>(),
    textInBase: vi.fn<GitPort["textInBase"]>(),
    renamedSince: vi.fn<GitPort["renamedSince"]>(),
  },
  exceptionRepositoryOf: vi.fn<ExceptionRepositoryOf>(),
  moduleUrl: request.moduleUrl,
  remedyInvocation: "installed-hone",
});

const createStagesOverReturning = (request: { readonly stages: RepositoryStages }) =>
  vi.fn<StagesOver>().mockReturnValue(request.stages);

const runCheckCommand = async (request: {
  readonly arguments: readonly string[];
  readonly stagesOver: StagesOver;
  readonly moduleUrl: string;
}) => {
  const processPort = processWith({ arguments: request.arguments });
  const readCommit = vi.fn<GitCommitPort["readCommit"]>().mockReturnValue({
    outcome: "failed",
    error: {
      kind: "git-failed",
      command: "git rev-parse",
      fault: { kind: "parser-text", parser: "git", text: "fatal: bad revision" },
    },
  });
  await runVersionTwoCheck({
    ports: {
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
      stagesOver: request.stagesOver,
    },
    command: createCommandRequest({ process: processPort, moduleUrl: request.moduleUrl }),
  });
  return {
    writes: vi.mocked(processPort.writeOut).mock.calls,
    exits: vi.mocked(processPort.exitWith).mock.calls,
    readCommit: readCommit.mock.calls,
  };
};

const createDebtStages = (request: {
  readonly reportCatalogue: SymptomCatalogue;
  readonly file: RepoPath;
  readonly place: RepoPath;
}): RepositoryStages => {
  const { file, place } = request;
  return createStubStages({
    reportCatalogue: request.reportCatalogue,
    records: () => ({
      outcome: "ok",
      value: {
        records: [
          {
            place: { file: place, index: 0 },
            record: {
              kind: "debt",
              symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
              reach: { reaches: "whole-symptom" },
              file,
              holding: { held: "stated" },
            },
          },
        ],
        refused: [],
        notes: [],
        base: { measured: "yes", placements: [] },
      },
    }),
    touched: () => ({ measured: "yes", paths: new Set([file]) }),
  });
};

describe("versionTwoCheckCommandOf", () => {
  it("prints a deletion-only pass without building the check stages", async () => {
    const process = processWith({ arguments: ["--repo", "/repo", "--pre-push", "upstream"] });
    const command = createCommandRequest({ process, moduleUrl: ENTRY_URL });
    const resolveScope = vi.fn<GitPrePushPort["resolveScope"]>().mockReturnValue({
      outcome: "ok",
      value: { kind: "deletions-only" },
    });
    const stagesOver = vi.fn<StagesOver>();
    const check = createVersionTwoCheck({
      read: vi.fn().mockResolvedValue({ kind: "piped", text: "Git's ref updates" }),
      git: { resolveScope },
    });
    const invoked = createCommandHandler({
      tool: check,
      ports: {
        ...command,
        namedEngine: { load: vi.fn() },
        recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
        gitCommit: {
          readCommit: vi.fn<GitCommitPort["readCommit"]>(),
          readMergeBase: vi.fn<GitCommitPort["readMergeBase"]>(),
        },
        gitTree: { pathsAt: vi.fn<GitTreePort["pathsAt"]>() },
        directory: { list: vi.fn(), create: vi.fn() },
        recordsSourceOf: vi.fn<RecordsSourceOf>(),
        settingsSourcesOf: vi.fn<SettingsSourcesOf>(),
        stagesOver,
      },
    });

    await invoked(command);

    expect(resolveScope.mock.calls).toEqual([
      [{ repoRoot: "/repo", remote: "upstream", updates: "Git's ref updates" }],
    ]);
    expect(stagesOver).not.toHaveBeenCalled();
    expect(process.writeOut).toHaveBeenCalledWith({
      text: expect.stringMatching(/^pre-push: [^\n]*\nverdict: pass\n$/u),
    });
    expect(process.exitWith).toHaveBeenCalledWith({ code: 0 });
  });

  it.each<{
    readonly name: string;
    readonly error: Extract<
      ReturnType<GitPrePushPort["resolveScope"]>,
      { readonly outcome: "failed" }
    >["error"];
    readonly line: RegExp;
  }>([
    {
      name: "the ref whose commit is not checked out",
      error: { kind: "pushed-ref-not-checked-out", ref: "refs/heads/topic" },
      line: /^load failure: git-failed .*\brefs\/heads\/topic\b.*\n$/u,
    },
    {
      name: "what git said",
      error: {
        kind: "git-failed",
        command: "git rev-parse",
        fault: { kind: "parser-text", parser: "git", text: "fatal: not a repository" },
      },
      line: /^load failure: git-failed git rev-parse: fatal: not a repository\n$/u,
    },
  ])("stops a push it cannot check, printing $name", async ({ error, line }) => {
    const process = processWith({ arguments: ["--repo", "/repo", "--pre-push", "upstream"] });
    const command = createCommandRequest({ process, moduleUrl: ENTRY_URL });
    const stagesOver = vi.fn<StagesOver>();
    const check = createVersionTwoCheck({
      read: vi.fn().mockResolvedValue({ kind: "piped", text: "Git's ref updates" }),
      git: { resolveScope: () => ({ outcome: "failed", error }) },
    });
    const invoked = createCommandHandler({
      tool: check,
      ports: {
        ...command,
        namedEngine: { load: vi.fn() },
        recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
        gitCommit: {
          readCommit: vi.fn<GitCommitPort["readCommit"]>(),
          readMergeBase: vi.fn<GitCommitPort["readMergeBase"]>(),
        },
        gitTree: { pathsAt: vi.fn<GitTreePort["pathsAt"]>() },
        directory: { list: vi.fn(), create: vi.fn() },
        recordsSourceOf: vi.fn<RecordsSourceOf>(),
        settingsSourcesOf: vi.fn<SettingsSourcesOf>(),
        stagesOver,
      },
    });

    await invoked(command);

    const writes = vi.mocked(process.writeOut).mock.calls;
    const exits = vi.mocked(process.exitWith).mock.calls;

    expect({ writes, exits }).toEqual({
      writes: [[{ text: expect.stringMatching(line) }]],
      exits: [[{ code: 2 }]],
    });
    expect(stagesOver).not.toHaveBeenCalled();
  });

  it("refuses a pre-push check run from a terminal, which pipes it no pushed refs, asking Git nothing", async () => {
    const process = processWith({ arguments: ["--repo", "/repo", "--pre-push", "upstream"] });
    const command = createCommandRequest({ process, moduleUrl: ENTRY_URL });
    const resolveScope = vi.fn<GitPrePushPort["resolveScope"]>();
    const check = createVersionTwoCheck({
      read: vi.fn().mockResolvedValue({ kind: "terminal" }),
      git: { resolveScope },
    });
    const invoked = createCommandHandler({
      tool: check,
      ports: {
        ...command,
        namedEngine: { load: vi.fn() },
        recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
        gitCommit: {
          readCommit: vi.fn<GitCommitPort["readCommit"]>(),
          readMergeBase: vi.fn<GitCommitPort["readMergeBase"]>(),
        },
        gitTree: { pathsAt: vi.fn<GitTreePort["pathsAt"]>() },
        directory: { list: vi.fn(), create: vi.fn() },
        recordsSourceOf: vi.fn<RecordsSourceOf>(),
        settingsSourcesOf: vi.fn<SettingsSourcesOf>(),
        stagesOver: vi.fn<StagesOver>(),
      },
    });

    await invoked(command);

    const writes = vi.mocked(process.writeOut).mock.calls;
    const exits = vi.mocked(process.exitWith).mock.calls;

    expect({ writes, exits }).toEqual({
      writes: [
        [
          {
            text: expect.stringMatching(
              /^load failure: arguments-invalid .*\bhone check --pre-push\b.*\n$/u,
            ),
          },
        ],
      ],
      exits: [[{ code: 2 }]],
    });
    expect(resolveScope).not.toHaveBeenCalled();
  });

  it("refuses --pre-push given to the check that runs outside the hook", () => {
    const parsed = VERSION_TWO_CHECK.parse({
      arguments: ["--repo", "/repo", "--pre-push", "upstream"],
    });

    expect(parsed).toEqual({
      outcome: "failed",
      error: { kind: "arguments-invalid", problem: { kind: "pre-push-outside-hook" } },
    });
  });

  it("checks a push from its branch point with the remote's default branch, resolved once, printing that commit as the base", async () => {
    const reportCatalogue = createReportCatalogue();
    const givenCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(givenCommit.outcome === "ok");
    const mergeBaseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(mergeBaseCommit.outcome === "ok");
    const process = processWith({ arguments: ["--repo", "/repo", "--pre-push", "upstream"] });
    const command = createCommandRequest({ process, moduleUrl: ENTRY_URL });
    const check = createVersionTwoCheck({
      read: async () => ({ kind: "piped", text: "Git's ref updates" }),
      git: { resolveScope: () => ({ outcome: "ok", value: { kind: "check" } }) },
    });
    const readCommit = vi.fn<GitCommitPort["readCommit"]>().mockReturnValue({
      outcome: "ok",
      value: givenCommit.value,
    });
    const readMergeBase = vi.fn<GitCommitPort["readMergeBase"]>().mockReturnValue({
      outcome: "ok",
      value: mergeBaseCommit.value,
    });
    const invoked = createCommandHandler({
      tool: check,
      ports: {
        ...command,
        namedEngine: { load: vi.fn() },
        recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
        gitCommit: { readCommit, readMergeBase },
        gitTree: { pathsAt: vi.fn<GitTreePort["pathsAt"]>() },
        directory: { list: vi.fn(), create: vi.fn() },
        recordsSourceOf: vi.fn<RecordsSourceOf>(),
        settingsSourcesOf: vi.fn<SettingsSourcesOf>(),
        stagesOver: () => createStubStages({ reportCatalogue }),
      },
    });

    await invoked(command);

    const writes = vi.mocked(process.writeOut).mock.calls;
    const exits = vi.mocked(process.exitWith).mock.calls;

    expect({
      writes,
      exits,
      readCommit: readCommit.mock.calls,
      readMergeBase: readMergeBase.mock.calls,
    }).toEqual({
      writes: [
        [
          {
            text: "base: ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e (branch point with refs/remotes/upstream/HEAD)\nverdict: pass\n",
          },
        ],
      ],
      exits: [[{ code: 0 }]],
      readCommit: [[{ repoRoot: "/repo", revision: "refs/remotes/upstream/HEAD" }]],
      readMergeBase: [[{ repoRoot: "/repo", commit: "1234567890abcdef1234567890abcdef12345678" }]],
    });
  });

  it("hands a push the prune command naming the remote's default branch it was measured against", async () => {
    const reportCatalogue = createReportCatalogue();
    const givenCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(givenCommit.outcome === "ok");
    const mergeBaseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(mergeBaseCommit.outcome === "ok");
    const process = processWith({ arguments: ["--repo", "/repo", "--pre-push", "upstream"] });
    const command = createCommandRequest({ process, moduleUrl: ENTRY_URL });
    const check = createVersionTwoCheck({
      read: async () => ({ kind: "piped", text: "Git's ref updates" }),
      git: { resolveScope: () => ({ outcome: "ok", value: { kind: "check" } }) },
    });
    const readCommit: GitCommitPort["readCommit"] = () => ({
      outcome: "ok",
      value: givenCommit.value,
    });
    const readMergeBase: GitCommitPort["readMergeBase"] = () => ({
      outcome: "ok",
      value: mergeBaseCommit.value,
    });
    const debtFile = createRepoPath(FILE_A);
    assert(debtFile.outcome === "ok");
    const debtPlace = createRepoPath(DEBT_PLACE);
    assert(debtPlace.outcome === "ok");
    const invoked = createCommandHandler({
      tool: check,
      ports: {
        ...command,
        namedEngine: { load: vi.fn() },
        recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
        gitCommit: { readCommit, readMergeBase },
        gitTree: { pathsAt: vi.fn<GitTreePort["pathsAt"]>() },
        directory: { list: vi.fn(), create: vi.fn() },
        recordsSourceOf: vi.fn<RecordsSourceOf>(),
        settingsSourcesOf: vi.fn<SettingsSourcesOf>(),
        stagesOver: () =>
          createDebtStages({ reportCatalogue, file: debtFile.value, place: debtPlace.value }),
      },
    });

    await invoked(command);

    const writes = vi.mocked(process.writeOut).mock.calls;
    const exits = vi.mocked(process.exitWith).mock.calls;

    expect({
      writes,
      exits,
    }).toEqual({
      writes: [
        [
          {
            text: `base: ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e (branch point with refs/remotes/upstream/HEAD)
forfeited (1)
claimed-type debt src/a.ts; this change touched its file, so it no longer answers: fix what it held, then run npm exec --no -- hone prune-debt --repo ../repo --target refs/remotes/upstream/HEAD to remove it
verdict: fail
`,
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });

  it("keeps the checked package and pinned revision in the prune remedy", async () => {
    const reportCatalogue = createReportCatalogue();
    const givenCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(givenCommit.outcome === "ok");
    const process = processWith({
      arguments: [
        "--repo",
        "packages/service",
        "--base-revision",
        "1234567890abcdef1234567890abcdef12345678",
      ],
    });
    const command = createCommandRequest({ process, moduleUrl: ENTRY_URL });
    const check = createVersionTwoCheck({
      read: async () => ({ kind: "piped", text: "Git's ref updates" }),
      git: { resolveScope: vi.fn() },
    });
    const readCommit: GitCommitPort["readCommit"] = () => ({
      outcome: "ok",
      value: givenCommit.value,
    });
    const readMergeBase: GitCommitPort["readMergeBase"] = () => ({
      outcome: "ok",
      value: givenCommit.value,
    });
    const debtFile = createRepoPath(FILE_A);
    assert(debtFile.outcome === "ok");
    const debtPlace = createRepoPath(DEBT_PLACE);
    assert(debtPlace.outcome === "ok");
    const invoked = createCommandHandler({
      tool: check,
      ports: {
        ...command,
        namedEngine: { load: vi.fn() },
        gitCommit: { readCommit, readMergeBase },
        gitTree: { pathsAt: vi.fn<GitTreePort["pathsAt"]>() },
        directory: { list: vi.fn(), create: vi.fn() },
        recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
        recordsSourceOf: vi.fn<RecordsSourceOf>(),
        settingsSourcesOf: vi.fn<SettingsSourcesOf>(),
        stagesOver: () =>
          createDebtStages({ reportCatalogue, file: debtFile.value, place: debtPlace.value }),
      },
    });

    await invoked(command);

    const writes = vi.mocked(process.writeOut).mock.calls;

    expect(writes).toEqual([
      [
        {
          text: `forfeited (1)
claimed-type debt src/a.ts; this change touched its file, so it no longer answers: fix what it held, then run npm exec --no -- hone prune-debt --repo packages/service --base-revision 1234567890abcdef1234567890abcdef12345678 to remove it
verdict: fail
`,
        },
      ],
    ]);
  });

  it("asks for the remote's default branch to be set when the push target cannot be read", async () => {
    const reportCatalogue = createReportCatalogue();
    const process = processWith({ arguments: ["--repo", "/repo", "--pre-push", "upstream"] });
    const command = createCommandRequest({ process, moduleUrl: ENTRY_URL });
    const check = createVersionTwoCheck({
      read: async () => ({ kind: "piped", text: "Git's ref updates" }),
      git: { resolveScope: () => ({ outcome: "ok", value: { kind: "check" } }) },
    });
    const readCommit: GitCommitPort["readCommit"] = () => ({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: "git rev-parse",
        fault: { kind: "parser-text", parser: "git", text: "fatal: bad revision" },
      },
    });
    const readMergeBase = vi.fn<GitCommitPort["readMergeBase"]>();
    const invoked = createCommandHandler({
      tool: check,
      ports: {
        ...command,
        namedEngine: { load: vi.fn() },
        recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
        gitCommit: { readCommit, readMergeBase },
        gitTree: { pathsAt: vi.fn<GitTreePort["pathsAt"]>() },
        directory: { list: vi.fn(), create: vi.fn() },
        recordsSourceOf: vi.fn<RecordsSourceOf>(),
        settingsSourcesOf: vi.fn<SettingsSourcesOf>(),
        stagesOver: () => createStubStages({ reportCatalogue }),
      },
    });

    await invoked(command);

    const writes = vi.mocked(process.writeOut).mock.calls;
    const exits = vi.mocked(process.exitWith).mock.calls;

    expect({
      writes,
      exits,
      readMergeBase: readMergeBase.mock.calls,
    }).toEqual({
      writes: [
        [
          {
            text: expect.stringMatching(
              /^load failure: default-branch-unreadable refs\/remotes\/upstream\/HEAD\b[^\n]*\n$/u,
            ),
          },
        ],
      ],
      exits: [[{ code: 2 }]],
      readMergeBase: [],
    });
  });

  it("asks for the full history when the push target shares no merge base with HEAD", async () => {
    const reportCatalogue = createReportCatalogue();
    const givenCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(givenCommit.outcome === "ok");
    const process = processWith({ arguments: ["--repo", "/repo", "--pre-push", "upstream"] });
    const command = createCommandRequest({ process, moduleUrl: ENTRY_URL });
    const check = createVersionTwoCheck({
      read: async () => ({ kind: "piped", text: "Git's ref updates" }),
      git: { resolveScope: () => ({ outcome: "ok", value: { kind: "check" } }) },
    });
    const readCommit: GitCommitPort["readCommit"] = () => ({
      outcome: "ok",
      value: givenCommit.value,
    });
    const readMergeBase: GitCommitPort["readMergeBase"] = () => ({
      outcome: "failed",
      error: { kind: "no-merge-base" },
    });
    const invoked = createCommandHandler({
      tool: check,
      ports: {
        ...command,
        namedEngine: { load: vi.fn() },
        recordsReader: { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() },
        gitCommit: { readCommit, readMergeBase },
        gitTree: { pathsAt: vi.fn<GitTreePort["pathsAt"]>() },
        directory: { list: vi.fn(), create: vi.fn() },
        recordsSourceOf: vi.fn<RecordsSourceOf>(),
        settingsSourcesOf: vi.fn<SettingsSourcesOf>(),
        stagesOver: () => createStubStages({ reportCatalogue }),
      },
    });

    await invoked(command);

    const writes = vi.mocked(process.writeOut).mock.calls;
    const exits = vi.mocked(process.exitWith).mock.calls;

    expect({
      writes,
      exits,
    }).toEqual({
      writes: [
        [
          {
            text: expect.stringMatching(
              /^load failure: default-branch-without-merge-base refs\/remotes\/upstream\/HEAD\b[^\n]*\n$/u,
            ),
          },
        ],
      ],
      exits: [[{ code: 2 }]],
    });
  });

  it("prints the report's verdict and exits 0 when the run is clean", async () => {
    const reportCatalogue = createReportCatalogue();

    const ran = await runCheckCommand({
      moduleUrl: ENTRY_URL,
      arguments: ["--repo", "/repo"],
      stagesOver: createStagesOverReturning({
        stages: createStubStages({ reportCatalogue }),
      }),
    });

    expect(ran).toEqual({
      readCommit: [],
      writes: [[{ text: "verdict: pass\n" }]],
      exits: [[{ code: 0 }]],
    });
  });

  it("prints the findings and the verdict, and exits 1, when the run fails", async () => {
    const reportCatalogue = createReportCatalogue();
    const castFile = createRepoPath(FILE_A);
    assert(castFile.outcome === "ok");
    const castMeasurement: BoundCheckMeasurement = {
      check: "claimed-type#cast-expressions",
      file: castFile.value,
      ruleSet: TOOL_RULE_SET,
    };
    const failingStages = createStubStages({
      reportCatalogue,
      engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
        outcome: "ok",
        value: [
          {
            ...CLEAN_RUN,
            hits: [
              { ...castMeasurement, anchor: { line: 4, column: 9 }, snippet: "body as Event" },
            ],
            coverage: { kind: "scoped", candidateFiles: [castFile.value], inapplicable: [] },
            measured: [castMeasurement],
          },
        ],
      }),
    });

    const ran = await runCheckCommand({
      moduleUrl: ENTRY_URL,
      arguments: ["--repo", "/repo"],
      stagesOver: createStagesOverReturning({ stages: failingStages }),
    });

    expect(ran).toEqual({
      readCommit: [],
      writes: [
        [
          {
            text: `findings (1)
claimed-type#cast-expressions eslint src/a.ts:4:9 body as Event symptom: claimed-type (../install/rules/typescript/symptoms/claimed-type.md) may indicate: declared-not-asserted correct uses: authorised-location (a schema proves the type)
symptoms (1)
claimed-type: Claimed type. May indicate: gives a value its type: or needs it narrower → Declared, not asserted. The breach usually sits at the producer. Read ../install/rules/typescript/symptoms/claimed-type.md
findings for claimed-type#cast-expressions: 1
verdict: fail
`,
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });

  it("prints a line for each package file the engine found missing or out of date, and fails, though the root projection is current", async () => {
    const reportCatalogue = createReportCatalogue();
    const missingSlice = createRepoPath("packages/a/hone.eslint.mjs");
    assert(missingSlice.outcome === "ok");
    const staleSlice = createRepoPath("packages/b/hone.eslint.mjs");
    assert(staleSlice.outcome === "ok");
    const stages = createStubStages({
      reportCatalogue,
      engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
        outcome: "ok",
        value: [
          {
            ...CLEAN_RUN,
            slices: [
              { file: missingSlice.value, state: "missing" },
              { file: staleSlice.value, state: "out-of-date" },
            ],
          },
        ],
      }),
    });

    const ran = await runCheckCommand({
      moduleUrl: ENTRY_URL,
      arguments: ["--repo", "/repo"],
      stagesOver: createStagesOverReturning({ stages }),
    });

    expect(ran).toEqual({
      readCommit: [],
      writes: [
        [
          {
            text: `projection-problems (2)
eslint missing packages/a/hone.eslint.mjs: that slice is not written; run npm exec --no -- hone project --repo ../repo and commit every file it writes
eslint out-of-date packages/b/hone.eslint.mjs: that slice differs from what hone project writes now; run npm exec --no -- hone project --repo ../repo and commit every file it writes
verdict: fail
`,
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });

  it("builds the stages over the repository and the install the command runs from, and asks them for the base revision given", async () => {
    const reportCatalogue = createReportCatalogue();
    const stagesOver = createStagesOverReturning({
      stages: createStubStages({ reportCatalogue }),
    });

    const ran = await runCheckCommand({
      moduleUrl: ENTRY_URL,
      arguments: ["--repo", "/repo", "--base-revision", "origin/main"],
      stagesOver,
    });

    const handedCall = stagesOver.mock.calls[0];
    assert.isDefined(handedCall);
    const [handed] = handedCall;

    expect(handed.locations).toEqual({
      repoRoot: "/repo",
      installRoot: "/install",
      moduleExtension: ".ts",
    });
    expect(ran.readCommit).toEqual([[{ repoRoot: "/repo", revision: "origin/main" }]]);
  });

  it("refuses a target git cannot read, naming it, and exits 2", async () => {
    const reportCatalogue = createReportCatalogue();

    const ran = await runCheckCommand({
      moduleUrl: ENTRY_URL,
      arguments: ["--repo", "/repo", "--target", "origin/main"],
      stagesOver: createStagesOverReturning({
        stages: createStubStages({ reportCatalogue }),
      }),
    });

    expect(ran).toEqual({
      readCommit: [[{ repoRoot: "/repo", revision: "origin/main" }]],
      writes: [
        [
          {
            text: expect.stringMatching(
              /^load failure: target-unreadable origin\/main\b[^\n]*\n$/u,
            ),
          },
        ],
      ],
      exits: [[{ code: 2 }]],
    });
  });

  it("prints the load failure line and exits 2 when a stage fails", async () => {
    const reportCatalogue = createReportCatalogue();
    const stages = createStubStages({
      reportCatalogue,
      settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
        outcome: "failed",
        error: { context: "settings", failure: { kind: "config-absent", repo: "/repo" } },
      }),
    });

    const ran = await runCheckCommand({
      moduleUrl: ENTRY_URL,
      arguments: ["--repo", "/repo"],
      stagesOver: createStagesOverReturning({ stages }),
    });

    expect(ran).toEqual({
      readCommit: [],
      writes: [
        [
          {
            text: expect.stringMatching(/^load failure: config-absent \/repo\b[^\n]*\n$/u),
          },
        ],
      ],
      exits: [[{ code: 2 }]],
    });
  });

  it("prints the upgrade-needed line naming the upgrade command for this repository", async () => {
    const reportCatalogue = createReportCatalogue();
    const upgrade: RunLoadFailure = {
      context: "settings",
      failure: {
        kind: "upgrade-needed",
        path: "/repo/disciplines.json",
        outdated: "version-one-file",
      },
    };
    const stages = createStubStages({
      reportCatalogue,
      records: vi
        .fn<VersionTwoStages["records"]>()
        .mockReturnValue({ outcome: "failed", error: upgrade }),
    });

    const ran = await runCheckCommand({
      moduleUrl: ENTRY_URL,
      arguments: ["--repo", "/repo"],
      stagesOver: createStagesOverReturning({ stages }),
    });

    expect(ran).toEqual({
      readCommit: [],
      writes: [
        [
          {
            text: expect.stringMatching(
              /^load failure: upgrade-needed disciplines\.json\b[^\n]*\bhone upgrade --repo \.\.\/repo\b[^\n]*\n$/u,
            ),
          },
        ],
      ],
      exits: [[{ code: 2 }]],
    });
  });

  it("prints the install-root-unresolvable line as it is, and exits 2, when the command was not started from a file", async () => {
    const reportCatalogue = createReportCatalogue();
    const stagesOver = createStagesOverReturning({
      stages: createStubStages({ reportCatalogue }),
    });

    const ran = await runCheckCommand({
      moduleUrl: "https://example.com/tool-command.js",
      arguments: ["--repo", "/repo"],
      stagesOver,
    });

    expect(ran).toEqual({
      readCommit: [],
      writes: [
        [
          {
            text: expect.stringMatching(
              /^load failure: install-root-unresolvable https:\/\/example\.com\/tool-command\.js\b[^\n]*\n$/u,
            ),
          },
        ],
      ],
      exits: [[{ code: 2 }]],
    });
    expect(stagesOver).not.toHaveBeenCalled();
  });

  it("prints an arguments-invalid line, exits 2 and builds no stages when the arguments are not readable", async () => {
    const reportCatalogue = createReportCatalogue();
    const stagesOver = createStagesOverReturning({
      stages: createStubStages({ reportCatalogue }),
    });

    const ran = await runCheckCommand({ moduleUrl: ENTRY_URL, arguments: ["--repo"], stagesOver });

    expect(ran).toEqual({
      readCommit: [],
      writes: [
        [{ text: expect.stringMatching(/^load failure: arguments-invalid --repo\b[^\n]*\n$/u) }],
      ],
      exits: [[{ code: 2 }]],
    });
    expect(stagesOver).not.toHaveBeenCalled();
  });

  it("refuses --report-output failures-only, which version 2 calls actionable, building no stages", async () => {
    const reportCatalogue = createReportCatalogue();
    const stagesOver = createStagesOverReturning({
      stages: createStubStages({ reportCatalogue }),
    });

    const ran = await runCheckCommand({
      moduleUrl: ENTRY_URL,
      arguments: ["--repo", "/repo", "--report-output", "failures-only"],
      stagesOver,
    });

    expect(ran).toEqual({
      readCommit: [],
      writes: [
        [
          {
            text: 'load failure: arguments-invalid --report-output takes full, actionable, actionable-with-counts, counts or verdict-only, not "failures-only"\n',
          },
        ],
      ],
      exits: [[{ code: 2 }]],
    });
    expect(stagesOver).not.toHaveBeenCalled();
  });
});

const EMPTY_RUN_REPORT: RunReport = {
  judged: "touched-debt",
  "nested-repositories": [],
  "not-in-git": [],
  excluded: [],
  fixtures: [],
  "not-adopted": [],
  "not-run": [],
  editions: [],
  forfeitures: [],
  findings: [],
  answered: [],
  held: [],
  available: [],
  stale: [],
  unjudged: [],
  forfeited: [],
  unrecorded: [],
  debtCounts: [],
  debtFindingCounts: createFindingCounts({ findings: [] }),
  misnamed: [],
  paid: [],
  refused: [],
  unmeasured: [],
  "projection-problems": [],
  assessment: [],
  "settings-notes": [],
  "record-notes": [],
  carried: [],
  symptoms: [],
};

describe("mapCheckRunToReportRequest", () => {
  it("hands the printed report the run's report, content, engines and output, and the check's commands", () => {
    const reportCatalogue = createReportCatalogue();
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: reportCatalogue }],
    });
    const engines = createCheckEngines<HeldCheck>({ catalogues: [] });

    const handed = mapCheckRunToReportRequest({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
        fileText: {
          exists: () => "absent",
          read: () => ({
            outcome: "failed",
            error: { kind: "unreadable", path: "/repo/package.json", detail: "absent" },
          }),
          write: vi.fn<FileTextPort["write"]>(),
        },
      },
      produced: {
        located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
        commands: {
          projectCommand: "npm exec --no -- hone project --repo .",
          pruneCommand: "npm exec --no -- hone prune-debt --repo .",
        },
        run: {
          report: EMPTY_RUN_REPORT,
          content,
          engines,
          touched: { measured: "yes", paths: new Set() },
          output: "counts",
          runs: [],
          moved: [],
          records: [],
          changed: new Set(),
          request: { kind: "none" },
          base: { measured: "no", base: { state: "not-given" } },
        },
      },
    });

    const { showPage, ...rest } = handed;

    expect({ rest, showPage: typeof showPage }).toEqual({
      rest: {
        report: EMPTY_RUN_REPORT,
        base: { measured: "no", base: { state: "not-given" } },
        content,
        engines,
        output: "counts",
        projectCommand: "npm exec --no -- hone project --repo .",
        pruneCommand: "npm exec --no -- hone prune-debt --repo .",
      },
      showPage: "function",
    });
  });

  it("hands the printed report a page formatter relative to the repository", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");

    const { showPage } = mapCheckRunToReportRequest({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
        fileText: {
          exists: () => "absent",
          read: () => ({
            outcome: "failed",
            error: { kind: "unreadable", path: "/repo/package.json", detail: "absent" },
          }),
          write: vi.fn<FileTextPort["write"]>(),
        },
      },
      produced: {
        located: { repoRoot: repoRoot.value, installRoot: installRoot.value },
        commands: { projectCommand: "project", pruneCommand: "prune" },
        run: {
          report: EMPTY_RUN_REPORT,
          content: createRuleContent({ catalogues: [] }),
          engines: createCheckEngines<HeldCheck>({ catalogues: [] }),
          touched: { measured: "yes", paths: new Set() },
          output: "counts",
          runs: [],
          moved: [],
          records: [],
          changed: new Set(),
          request: { kind: "none" },
          base: { measured: "no", base: { state: "not-given" } },
        },
      },
    });
    const shownPage = showPage({ target: "/install/rules/typescript/symptoms/rebinding.md" });

    expect(shownPage).toBe("../install/rules/typescript/symptoms/rebinding.md");
  });
});
