import { assert, describe, expect, it, vi } from "vitest";

import type { BaseReads } from "../application/ports/base-reads.ts";
import type { CommandRequest } from "../application/ports/command-request.ts";
import type { NamedEngineRun } from "../application/ports/engine/engine-run.ts";
import type {
  DirectoryEntry,
  DirectoryPort,
} from "../application/ports/file-system/directory-port.ts";
import type { FileRemovalPort } from "../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { GitCommitPort } from "../application/ports/git-commit-port.ts";
import type { GitPort, GitTreePort } from "../application/ports/git-port.ts";
import type { ProcessPort } from "../application/ports/host/process-port.ts";
import type { VersionOneCommandRequest } from "../application/ports/version-one-command-request.ts";
import type { NamedSettingsReading } from "../application/run/settings/read-settings.ts";
import type { VersionTwoStages } from "../application/run/version-two-run.ts";
import { createRuleContent } from "../domain/language-layer/rule-content.ts";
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
import type {
  PlacedRecord,
  RecordsReading,
  SymptomReach,
} from "../domain/records/hone-records/hone-record.ts";
import type { RunLoadFailure } from "../domain/report/run-load-failure.ts";
import { createCommit } from "../domain/repository/commit.ts";
import type { RepoPath } from "../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../domain/repository/repo-path.ts";
import { areRepoPaths } from "../domain/repository/repo-paths.ts";
import type { TouchedSet } from "../domain/repository/touched-set.ts";
import { TOOL_RULE_SET } from "../domain/rule-set/clause-address.ts";
import { createEdition } from "../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../domain/rule-set/create-rule-set-name.ts";
import type { Edition } from "../domain/rule-set/edition-types.ts";
import type { BoundCheckHit, BoundCheckException } from "../domain/runner/check-observations.ts";
import type { ChecksSliceProblem } from "../domain/runner/checks-run-report.ts";
import type { ForfeitureAssessment } from "../domain/settings/assessment.ts";
import { DEFAULT_CONVENTIONS } from "../domain/settings/conventions.ts";
import { createSettingsSources } from "../infrastructure/hone-config-file/settings-sources.ts";
import { createRecordsFolder } from "../infrastructure/hone-records-folder/folder-layout/records-folder.ts";
import { createRecordsReader } from "../infrastructure/hone-records-folder/reading/records-reading.ts";
import { recordsEditor } from "../infrastructure/hone-records-folder/writing/records-edit.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import {
  AUTHORISE,
  VERSION_TWO_PRUNE_DEBT,
  VERSION_TWO_RECORD_DEBT,
  type VersionTwoRecordPorts,
} from "./commands.ts";
import { commandOf } from "./composed-command.ts";
import type { RepositoryStages, StagesOver } from "./version-two-stages.ts";

const versionTwoRecordDebtCommandOf =
  (ports: Omit<VersionTwoRecordPorts, keyof CommandRequest>) => (command: CommandRequest) => {
    const recordDebtCommand = commandOf({
      tool: VERSION_TWO_RECORD_DEBT,
      ports: { ...command, ...ports },
    });
    return recordDebtCommand({ ...command, remedyInvocation: "installed-hone" });
  };

const versionTwoPruneDebtCommandOf =
  (ports: Omit<VersionTwoRecordPorts, keyof CommandRequest>) => (command: CommandRequest) => {
    const pruneDebtCommand = commandOf({
      tool: VERSION_TWO_PRUNE_DEBT,
      ports: { ...command, ...ports },
    });
    return pruneDebtCommand({ ...command, remedyInvocation: "installed-hone" });
  };

const versionTwoAuthoriseCommandOf =
  (ports: Omit<VersionTwoRecordPorts, keyof CommandRequest>) => (command: CommandRequest) => {
    const authoriseCommand = commandOf({ tool: AUTHORISE, ports: { ...command, ...ports } });
    return authoriseCommand({ ...command, remedyInvocation: "installed-hone" });
  };

const recordsFolderPorts = (request: {
  readonly exists: "present" | "absent";
  readonly folders: readonly DirectoryEntry[];
  readonly files: readonly DirectoryEntry[];
  readonly text: string;
}): {
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
  readonly fileRemoval: FileRemovalPort;
} => ({
  fileText: {
    exists: vi.fn<FileTextPort["exists"]>().mockReturnValue(request.exists),
    read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: request.text }),
    write: vi.fn<FileTextPort["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
  },
  directory: {
    list: vi
      .fn<DirectoryPort["list"]>()
      .mockReturnValueOnce({ outcome: "ok", value: request.folders })
      .mockReturnValueOnce({ outcome: "ok", value: request.files }),
    create: vi.fn<DirectoryPort["create"]>().mockReturnValue({ outcome: "ok", value: undefined }),
  },
  fileRemoval: {
    remove: vi.fn<FileRemovalPort["remove"]>().mockReturnValue({ outcome: "ok", value: undefined }),
  },
});

const nothingHeld = () =>
  recordsFolderPorts({ exists: "absent", folders: [], files: [], text: "" });

const debtHeld = (request: { readonly text: string }) =>
  recordsFolderPorts({
    exists: "present",
    folders: [{ name: "debt", kind: "directory" }],
    files: [{ name: "claimed-type.json", kind: "file" }],
    text: request.text,
  });

const authorisedLocationHeld = (request: { readonly text: string }) =>
  recordsFolderPorts({
    exists: "present",
    folders: [{ name: "authorised-locations", kind: "directory" }],
    files: [{ name: "claimed-type.json", kind: "file" }],
    text: request.text,
  });

const createCommandRequest = (request: {
  readonly process: ProcessPort;
  readonly fileText: FileTextPort;
}): VersionOneCommandRequest => ({
  process: request.process,
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
  fileText: request.fileText,
  modules: { load: vi.fn() },
  git: {
    trackedPaths: vi.fn(),
    entriesNotInGit: vi.fn().mockReturnValue({ outcome: "ok", value: [] }),
    changedSince: vi.fn(),
    textInBase: vi.fn(),
    renamedSince: vi
      .fn<GitPort["renamedSince"]>()
      .mockReturnValue({ outcome: "ok", value: new Map() }),
  },
  exceptionRepositoryOf: vi.fn(),
  exceptionEntryParser: {
    parseExceptionEntries: vi.fn(),
    importedEntriesIn: vi.fn(),
    importSourcesOf: vi.fn(),
  },
  selectionRepositoryOf: vi.fn(),
  shownPathOfRepository: vi.fn(),
  moduleUrl: "file:///install/src/hone.ts",
});

const gitTreeStub = (): GitTreePort => ({ pathsAt: () => ({ outcome: "ok", value: [] }) });

const createAuthoriseArguments = (request: {
  readonly repo: string;
  readonly answers: string;
  readonly rootCause: string;
  readonly rootEvidence: string;
  readonly owner: string;
}): readonly string[] => [
  "--repo",
  request.repo,
  "--answers",
  request.answers,
  "--file",
  "src/a.ts",
  "--case",
  "gives-a-value-its-type",
  "--owes",
  "declared-not-asserted",
  "--why",
  "Why does the audit refuse tracker ids in carve-out names?",
  "--because",
  "The audit's name matcher accepts only lowercase slugs, and tracker ids carry uppercase letters.",
  "--evidence",
  "tools/audit/name-matcher.ts:14",
  "--why",
  "Why does the name matcher accept only lowercase slugs?",
  "--because",
  "It was copied from the branch-name validator, which lowercases because git refs fold case on Windows.",
  "--evidence",
  "tools/git/branch-name.ts:8",
  "--why",
  "Why was the matcher copied from the branch-name validator?",
  "--because",
  "No shared slug type existed when the audit landed, so each tool wrote its own pattern.",
  "--evidence",
  "PR #212, merged 2026-07-02",
  "--why",
  "Why did no shared slug type exist when the audit landed?",
  "--because",
  "The values package that now holds RepoPath was split out two months after the audit.",
  "--evidence",
  "packages/values/package.json:3",
  "--why",
  "Why was the values package split out after the audit?",
  "--because",
  "The split waited on the monorepo move, which left older tools on their own patterns.",
  "--evidence",
  "docs/decisions/0007-monorepo.md:21",
  "--root-cause",
  request.rootCause,
  "--root-evidence",
  request.rootEvidence,
  "--readback",
  "Older tools still carry pre-monorepo patterns, therefore the audit never adopted the shared slug type, therefore its matcher copied the branch-name validator's lowercase rule, therefore the audit refuses tracker ids in carve-out names.",
  "--owner",
  request.owner,
];

const WHOLE_SYMPTOM: SymptomReach = { reaches: "whole-symptom" };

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
} satisfies Check;

const TEST_BODY_CHECK = {
  name: "test-body",
  symptom: BRANCH_IN_A_TEST,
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
  symptom: CLAIMED_TYPE,
  page: "claimed-type/cast-expressions.md",
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
} satisfies Check;

const createReport = () => {
  const catalogue: SymptomCatalogue = {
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
  };
  return { catalogue };
};

const FILE_A = "src/a.ts";

const RECORDS_FOLDER = "hone-records";

const DEBT_RECORD_FILE = "hone-records/debt/claimed-type.json";

const PROJECTION_FILE = "hone.eslint.mjs";

const createSettingsReading = (request: {
  readonly forfeiture: ForfeitureAssessment;
  readonly edition: Edition;
  readonly reportParts: { readonly catalogue: SymptomCatalogue };
}): NamedSettingsReading => ({
  content: createRuleContent({
    catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: request.reportParts.catalogue }],
  }),
  available: [],
  selection: {
    selected: [
      {
        address: { ruleSet: TOOL_RULE_SET, check: "claimed-type#cast-expressions" },
        exceptions: "allowed",
        binding: {
          address: "claimed-type#cast-expressions",
          ruleSet: TOOL_RULE_SET,
          engine: ESLINT,
          checkOptions: { kind: "piece" },
          pieceRoot: "/install/cast",
          settings: {},
          settingValues: {},
          anchor: { kind: "file" },
          edition: request.edition,
        },
        editions: {
          declared: [request.edition],
          default: request.edition,
          latest: request.edition,
        },
      },
    ],
    notAdopted: [],
    notRun: [],
    excluded: [],
    eslintConfigRoots: [],
  },
  runSettings: { reportOutput: "actionable", assessment: { forfeiture: request.forfeiture } },
  eslintConfigLookup: { lookup: "detected" },
  eslintProjectionKind: "mjs",
  target: undefined,
  conventions: DEFAULT_CONVENTIONS,
  notes: [],
});

const NO_RECORDS: RecordsReading = {
  records: [],
  refused: [],
  notes: [],
  base: { measured: "yes", placements: [] },
};

const createHeldDebt = (request: {
  readonly fileA: RepoPath;
  readonly debtFile: RepoPath;
}): PlacedRecord => ({
  place: { file: request.debtFile, index: 0 },
  record: {
    kind: "debt",
    symptom: CLAIMED_TYPE,
    reach: WHOLE_SYMPTOM,
    file: request.fileA,
    holding: { held: "stated" },
  },
});

const createCast = (request: { readonly fileA: RepoPath }): BoundCheckHit => ({
  ruleSet: "hone",
  check: "claimed-type#cast-expressions",
  file: request.fileA,
  anchor: { line: 4, column: 9 },
  snippet: "body as Event",
});

const runOf = (request: {
  readonly hits: readonly BoundCheckHit[];
  readonly fileA: RepoPath;
}): NamedEngineRun => ({
  mechanism: ESLINT,
  hits: request.hits,
  nativeExceptions: [],
  coverableKinds: [],
  projection: "current",
  coverage: {
    kind: "scoped",
    candidateFiles: [request.fileA],
    inapplicable: [],
  },
  comparedOutputs: [],
  slices: [],
  measured: request.hits,
  unprojectedFolders: [],
  misnamedRuleIds: [],
});

const createInlineDisable = (request: { readonly fileA: RepoPath }): BoundCheckException => ({
  ruleSet: "hone",
  kind: "inline-disable",
  check: "claimed-type#cast-expressions",
  file: request.fileA,
  line: 3,
  text: "// eslint-disable-next-line hone/claimed-type#cast-expressions",
  reach: "one-check",
  extent: "lines",
});

const createCommandLineOption = (request: {
  readonly location: RepoPath;
}): Extract<BoundCheckException, { readonly kind: "command-line-option" }> => ({
  ruleSet: "hone",
  kind: "command-line-option",
  check: "claimed-type#cast-expressions",
  location: request.location,
  script: "lint",
  option: "--no-inline-config",
  cause: { kind: "weakens-run" },
});

const runHoldingNatives = (request: {
  readonly nativeExceptions: readonly BoundCheckException[];
  readonly fileA: RepoPath;
}): NamedEngineRun => ({
  ...runOf({ hits: [], fileA: request.fileA }),
  nativeExceptions: request.nativeExceptions,
  coverableKinds: ["config-override", "inline-disable"],
});

const createNativeHoldingStages = (request: {
  readonly fileA: RepoPath;
  readonly nativeExceptions: readonly BoundCheckException[];
  readonly edition: Edition;
  readonly reportParts: { readonly catalogue: SymptomCatalogue };
}): RepositoryStages =>
  createStubStages({
    fileA: request.fileA,
    edition: request.edition,
    reportParts: request.reportParts,
    engines: vi
      .fn<VersionTwoStages["engines"]>()
      .mockResolvedValue({ outcome: "ok", value: [runHoldingNatives(request)] }),
  });

const createSettingsStage = (request: {
  readonly forfeiture: ForfeitureAssessment;
  readonly edition: Edition;
  readonly reportParts: { readonly catalogue: SymptomCatalogue };
}) =>
  vi
    .fn<VersionTwoStages["settings"]>()
    .mockReturnValue({ outcome: "ok", value: createSettingsReading(request) });

const createTouchedStage = (request: { readonly touched: TouchedSet }) =>
  vi.fn<VersionTwoStages["touched"]>().mockReturnValue(request.touched);

const BASE_READS: BaseReads = {
  records: vi.fn<BaseReads["records"]>(),
  renamed: vi.fn<BaseReads["renamed"]>(),
  changes: vi.fn<BaseReads["changes"]>(),
  comparability: vi.fn<BaseReads["comparability"]>(),
  changedFiles: vi.fn<BaseReads["changedFiles"]>(),
  landing: vi.fn<BaseReads["landing"]>().mockResolvedValue([]),
};

const createStubStages = ({
  fileA,
  edition,
  reportParts,
  ...request
}: Partial<RepositoryStages> & {
  readonly fileA: RepoPath;
  readonly edition: Edition;
  readonly reportParts: { readonly catalogue: SymptomCatalogue };
}): RepositoryStages => ({
  catalogue: vi
    .fn<VersionTwoStages["catalogue"]>()
    .mockReturnValue({ outcome: "ok", value: reportParts.catalogue }),
  settings: createSettingsStage({ forfeiture: "this-run", edition, reportParts }),
  reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue(BASE_READS),
  records: vi
    .fn<VersionTwoStages["records"]>()
    .mockReturnValue({ outcome: "ok", value: NO_RECORDS }),
  notInGit: () => [],
  tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
    outcome: "ok",
    value: {
      tree: { tracked: [fileA], unchecked: [], declaredConfigRoots: [] },
      nestedRepositories: [],
      unmatchedExcludes: [],
      unmatchedFixtures: [],
      fixtureFiles: [],
    },
  }),
  engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
    outcome: "ok",
    value: [runOf({ hits: [createCast({ fileA })], fileA })],
  }),
  projections: vi
    .fn<VersionTwoStages["projections"]>()
    .mockResolvedValue({ outcome: "ok", value: [] }),
  renamed: vi
    .fn<VersionTwoStages["renamed"]>()
    .mockReturnValue({ measured: "yes", renamed: new Map() }),
  touched: vi
    .fn<VersionTwoStages["touched"]>()
    .mockReturnValue({ measured: "yes", paths: new Set() }),
  ...request,
});

const createUnmeasuredStages = ({
  projectionFile,
  ...request
}: Parameters<typeof createStubStages>[0] & {
  readonly projectionFile: RepoPath;
}): RepositoryStages =>
  createStubStages({
    tree: () => ({
      outcome: "ok",
      value: {
        tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
        nestedRepositories: [],
        unmatchedExcludes: [],
        unmatchedFixtures: [],
        fixtureFiles: [],
      },
    }),
    engines: () =>
      Promise.resolve({
        outcome: "ok",
        value: [
          {
            ...runOf({ hits: [], fileA: request.fileA }),
            projection: "not-included",
            recovery: { kind: "engine-instructions", detail: "the projected rules must come last" },
            projectionFile,
          },
        ],
      }),
    ...request,
  });

const GIT_REVISION_FAILED = {
  kind: "git-failed",
  command: "git rev-parse",
  detail: "fatal: bad revision",
} as const;

const runCommandHandler = async (request: {
  readonly recordsFolder: RepoPath;
  readonly handler: typeof versionTwoRecordDebtCommandOf;
  readonly arguments: readonly string[];
  readonly stages: RepositoryStages;
  readonly held: {
    readonly fileText: FileTextPort;
    readonly directory: DirectoryPort;
    readonly fileRemoval: FileRemovalPort;
  };
}) => {
  const { held, recordsFolder } = request;
  const stagesOver = vi.fn<StagesOver>().mockReturnValue(request.stages);
  const readCommit = vi
    .fn<GitCommitPort["readCommit"]>()
    .mockReturnValue({ outcome: "failed", error: GIT_REVISION_FAILED });
  const process = {
    arguments: request.arguments,
    writeOut: vi.fn<ProcessPort["writeOut"]>(),
    writeError: vi.fn<ProcessPort["writeError"]>(),
    exitWith: vi.fn<ProcessPort["exitWith"]>(),
  };
  const command = request.handler({
    namedEngine: { load: vi.fn() },
    gitCommit: { readCommit, readMergeBase: vi.fn<GitCommitPort["readMergeBase"]>() },
    gitTree: gitTreeStub(),
    directory: held.directory,
    fileRemoval: held.fileRemoval,
    recordsSourceOf: (request) => createRecordsFolder({ ...request, recordsFolder }),
    settingsSourcesOf: createSettingsSources,
    stagesOver,
    recordsFolder,
    recordsReader: createRecordsReader({ recordsFolder }),
    recordsEditor,
  });
  await command(createCommandRequest({ process, fileText: held.fileText }));
  return {
    writes: process.writeOut.mock.calls,
    exits: process.exitWith.mock.calls,
    written: vi.mocked(held.fileText.write).mock.calls,
    removed: vi.mocked(held.fileRemoval.remove).mock.calls,
    stagesOver,
    readCommit,
  };
};

const CONFIG_ABSENT: RunLoadFailure = {
  context: "shared",
  failure: { kind: "config-absent", repo: "/repo" },
};

const CONFIG_ABSENT_LINE =
  "load failure: config-absent /repo holds no hone.config.json; give the folder that holds it, usually the repository root\n";

const ARGUMENTS_INVALID_LINE =
  "load failure: arguments-invalid --repo needs a value, as in --repo <dir>\n";

const RECORD_ARGUMENTS = ["--repo", "/repo", "--base-revision", "origin/main"] as const;

const DEBT_DOCUMENT =
  '{\n  "version": 2,\n  "records": [\n    {\n      "answers": "claimed-type#cast-expressions",\n      "file": "src/a.ts"\n    }\n  ]\n}\n';

const ONE_FINDING_DEBT_DOCUMENT =
  '{\n  "version": 2,\n  "records": [\n    {\n      "answers": "claimed-type#cast-expressions",\n      "file": "src/a.ts",\n      "findings": 1\n    }\n  ]\n}\n';

const DEBT_PATHS = { fileA: FILE_A, recordsFolder: RECORDS_FOLDER, debtFile: DEBT_RECORD_FILE };

describe("versionTwoRecordDebtCommandOf", () => {
  it("builds the stages over the repository, the install and the base revision given, and measures the change whether or not debt is held", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createStubStages({
      fileA: fileA.value,
      reportParts,
      edition: firstEdition.value,
    });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages,
      held: nothingHeld(),
    });

    const handedCall = ran.stagesOver.mock.calls[0];
    assert.isDefined(handedCall);
    const [handed] = handedCall;
    const measuredCall = vi.mocked(stages.touched).mock.calls[0];
    assert.isDefined(measuredCall);
    const [measured] = measuredCall;

    expect(handed.locations).toEqual({
      repoRoot: "/repo",
      installRoot: "/install",
      moduleExtension: ".ts",
    });
    expect(ran.readCommit.mock.calls).toEqual([[{ repoRoot: "/repo", revision: "origin/main" }]]);
    expect(measured.scope).toEqual({ forfeiture: "this-run", measuring: "always" });
  });

  it("heads what it prints with the branch point of the target it is given", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const givenCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(givenCommit.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const held = nothingHeld();
    const readCommit = vi.fn<GitCommitPort["readCommit"]>().mockReturnValue({
      outcome: "ok",
      value: givenCommit.value,
    });
    const readMergeBase = vi.fn<GitCommitPort["readMergeBase"]>().mockReturnValue({
      outcome: "ok",
      value: baseCommit.value,
    });
    const process = {
      arguments: ["--repo", "/repo", "--target", "origin/main"],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const command = versionTwoRecordDebtCommandOf({
      namedEngine: { load: vi.fn() },
      gitCommit: { readCommit, readMergeBase },
      gitTree: gitTreeStub(),
      directory: held.directory,
      fileRemoval: held.fileRemoval,
      recordsSourceOf: (request) =>
        createRecordsFolder({ ...request, recordsFolder: recordsFolder.value }),
      settingsSourcesOf: createSettingsSources,
      stagesOver: vi
        .fn<StagesOver>()
        .mockReturnValue(
          createStubStages({ fileA: fileA.value, reportParts, edition: firstEdition.value }),
        ),
      recordsFolder: recordsFolder.value,
      recordsReader: createRecordsReader({ recordsFolder: recordsFolder.value }),
      recordsEditor,
    });

    await command(createCommandRequest({ process, fileText: held.fileText }));

    expect({ writes: process.writeOut.mock.calls, exits: process.exitWith.mock.calls }).toEqual({
      writes: [
        [
          {
            text: "base: ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e (branch point with origin/main)\nclaimed-type#cast-expressions recorded src/a.ts\n",
          },
        ],
      ],
      exits: [[{ code: 0 }]],
    });
  });

  it("writes the debt the run found with its count of findings and prints it recorded, exit 0", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages: createStubStages({ fileA: fileA.value, reportParts, edition: firstEdition.value }),
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits }).toEqual({
      writes: [
        [
          {
            text: "claimed-type#cast-expressions recorded src/a.ts\n",
          },
        ],
      ],
      exits: [[{ code: 0 }]],
    });
    expect(ran.written).toEqual([
      [{ path: "/repo/hone-records/debt/claimed-type.json", text: ONE_FINDING_DEBT_DOCUMENT }],
    ]);
  });

  it("writes the debt under the records folder its ports carry", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const held = nothingHeld();
    const process = {
      arguments: RECORD_ARGUMENTS,
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const command = versionTwoRecordDebtCommandOf({
      namedEngine: { load: vi.fn() },
      gitCommit: {
        readCommit: () => ({ outcome: "failed", error: GIT_REVISION_FAILED }),
        readMergeBase: vi.fn<GitCommitPort["readMergeBase"]>(),
      },
      gitTree: gitTreeStub(),
      directory: held.directory,
      fileRemoval: held.fileRemoval,
      recordsSourceOf: (request) =>
        createRecordsFolder({ ...request, recordsFolder: recordsFolder.value }),
      settingsSourcesOf: createSettingsSources,
      stagesOver: () =>
        createStubStages({ fileA: fileA.value, reportParts, edition: firstEdition.value }),
      recordsFolder: recordsFolder.value,
      recordsReader: createRecordsReader({ recordsFolder: recordsFolder.value }),
      recordsEditor,
    });

    await command(createCommandRequest({ process, fileText: held.fileText }));
    const written = vi.mocked(held.fileText.write).mock.calls;

    expect(written).toEqual([
      [{ path: "/repo/config/records/debt/claimed-type.json", text: ONE_FINDING_DEBT_DOCUMENT }],
    ]);
  });

  it("writes the projection after recording debt, printing each projection file it wrote after the debt", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projections = vi.fn<VersionTwoStages["projections"]>().mockResolvedValue({
      outcome: "ok",
      value: [{ kind: "write", file: projectionFile.value, text: "export default [];\n" }],
    });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages: createStubStages({
        fileA: fileA.value,
        reportParts,
        edition: firstEdition.value,
        projections,
      }),
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits, written: ran.written }).toEqual({
      writes: [
        [{ text: "claimed-type#cast-expressions recorded src/a.ts\nhone.eslint.mjs written\n" }],
      ],
      exits: [[{ code: 0 }]],
      written: [
        [{ path: "/repo/hone-records/debt/claimed-type.json", text: ONE_FINDING_DEBT_DOCUMENT }],
        [{ path: "/repo/hone.eslint.mjs", text: "export default [];\n" }],
      ],
    });
  });

  it("writes no projection when it records nothing", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projections = vi.fn<VersionTwoStages["projections"]>();
    const stages = createStubStages({
      fileA: fileA.value,
      reportParts,
      edition: firstEdition.value,
      projections,
      engines: vi
        .fn<VersionTwoStages["engines"]>()
        .mockResolvedValue({ outcome: "ok", value: [runOf({ fileA: fileA.value, hits: [] })] }),
    });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages,
      held: nothingHeld(),
    });

    expect({
      writes: ran.writes,
      exits: ran.exits,
      projected: projections.mock.calls.length,
    }).toEqual({
      writes: [[{ text: "" }]],
      exits: [[{ code: 0 }]],
      projected: 0,
    });
  });

  it("keeps the debt it wrote when the projection then fails, saying the projection is not written and naming project, exit 2", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projections = vi
      .fn<VersionTwoStages["projections"]>()
      .mockResolvedValue({ outcome: "failed", error: CONFIG_ABSENT });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages: createStubStages({
        fileA: fileA.value,
        reportParts,
        edition: firstEdition.value,
        projections,
      }),
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits, written: ran.written }).toEqual({
      writes: [
        [
          {
            text: "claimed-type#cast-expressions recorded src/a.ts\nthe records above are written, but writing the projection failed: run npm exec --no -- hone project --repo ../repo once the failure below is fixed\nload failure: config-absent /repo holds no hone.config.json; give the folder that holds it, usually the repository root\n",
          },
        ],
      ],
      exits: [[{ code: 2 }]],
      written: [
        [{ path: "/repo/hone-records/debt/claimed-type.json", text: ONE_FINDING_DEBT_DOCUMENT }],
      ],
    });
  });

  it("repoints a record held at a path git moved, prints the repoint, and records nothing", async () => {
    const paths = { ...DEBT_PATHS, cart: "src/cart.ts" };
    assert(areRepoPaths(paths));
    const { fileA, recordsFolder, debtFile, cart } = paths;
    const heldDebt = createHeldDebt({ fileA, debtFile });
    const cast = createCast({ fileA });
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages: createStubStages({
        fileA,
        reportParts,
        edition: firstEdition.value,
        records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({
          outcome: "ok",
          value: {
            ...NO_RECORDS,
            records: [heldDebt],
            base: { measured: "yes", placements: [heldDebt] },
          },
        }),
        renamed: vi.fn<VersionTwoStages["renamed"]>().mockReturnValue({
          measured: "yes",
          renamed: new Map([[cart, { basePath: fileA, content: "unchanged" }]]),
        }),
        engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
          outcome: "ok",
          value: [
            {
              ...runOf({ fileA, hits: [{ ...cast, file: cart }] }),
              coverage: { kind: "scoped", candidateFiles: [cart], inapplicable: [] },
            },
          ],
        }),
      }),
      held: debtHeld({ text: DEBT_DOCUMENT }),
    });

    expect({ writes: ran.writes, exits: ran.exits, written: ran.written }).toEqual({
      writes: [
        [
          {
            text: "hone-records/debt/claimed-type.json records[0] repointed to src/cart.ts\n",
          },
        ],
      ],
      exits: [[{ code: 0 }]],
      written: [
        [
          {
            path: "/repo/hone-records/debt/claimed-type.json",
            text: '{\n  "version": 2,\n  "records": [\n    {\n      "answers": "claimed-type#cast-expressions",\n      "file": "src/cart.ts"\n    }\n  ]\n}\n',
          },
        ],
      ],
    });
  });

  it("records debt on a touched file, leaving its forfeiture to the check, when the repository's own setting is this-run", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const touched = createTouchedStage({
      touched: { measured: "yes", paths: new Set([fileA.value]) },
    });
    const stages = createStubStages({
      fileA: fileA.value,
      reportParts,
      edition: firstEdition.value,
      touched,
      settings: createSettingsStage({
        reportParts,
        edition: firstEdition.value,
        forfeiture: "this-run",
      }),
    });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages,
      held: nothingHeld(),
    });

    expect(touched).toHaveBeenCalledWith({
      scope: { forfeiture: "this-run", measuring: "always" },
      records: NO_RECORDS,
      renamed: { measured: "yes", renamed: new Map() },
      changes: BASE_READS.changes,
      comparability: BASE_READS.comparability,
    });
    expect(ran.writes).toEqual([[{ text: "claimed-type#cast-expressions recorded src/a.ts\n" }]]);
  });

  it("writes debt on a touched file when the repository's own setting is elsewhere", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const touched = createTouchedStage({ touched: { measured: "elsewhere" } });
    const stages = createStubStages({
      fileA: fileA.value,
      reportParts,
      edition: firstEdition.value,
      touched,
      settings: createSettingsStage({
        reportParts,
        edition: firstEdition.value,
        forfeiture: "elsewhere",
      }),
    });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages,
      held: nothingHeld(),
    });

    expect(touched).toHaveBeenCalledWith({
      scope: { forfeiture: "elsewhere" },
      records: NO_RECORDS,
      renamed: { measured: "yes", renamed: new Map() },
      changes: BASE_READS.changes,
      comparability: BASE_READS.comparability,
    });
    expect(stages.reads).toHaveBeenNthCalledWith(1, {
      base: {
        measured: "no",
        base: { state: "git-failed", revision: "origin/main", gitMessage: "fatal: bad revision" },
      },
    });
    expect(ran.writes).toEqual([
      [
        {
          text: "claimed-type#cast-expressions recorded src/a.ts\n",
        },
      ],
    ]);
    expect(ran.written).toEqual([
      [{ path: "/repo/hone-records/debt/claimed-type.json", text: ONE_FINDING_DEBT_DOCUMENT }],
    ]);
  });

  it("leaves a file the person records as an authorised location, printing it left", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoRecordDebtCommandOf,
      arguments: [...RECORD_ARGUMENTS, "--leave", "src/a.ts"],
      stages: createStubStages({ fileA: fileA.value, reportParts, edition: firstEdition.value }),
      held: nothingHeld(),
    });

    expect(ran.writes).toEqual([
      [
        {
          text: "claimed-type#cast-expressions left src/a.ts: under --leave src/a.ts; record it as an authorised location with a why chain, or fix it\n",
        },
      ],
    ]);
    expect(ran.written).toEqual([]);
  });

  it("writes and prints nothing the second time, as the run reads the counted debt the first time wrote", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFile = createRepoPath(DEBT_RECORD_FILE);
    assert(debtFile.outcome === "ok");
    const heldDebt = createHeldDebt({ fileA: fileA.value, debtFile: debtFile.value });
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createStubStages({
      fileA: fileA.value,
      reportParts,
      edition: firstEdition.value,
      records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({
        outcome: "ok",
        value: {
          ...NO_RECORDS,
          records: [
            {
              place: heldDebt.place,
              record: {
                kind: "debt",
                symptom: CLAIMED_TYPE,
                reach: WHOLE_SYMPTOM,
                file: fileA.value,
                holding: { held: "stated" },
                findings: 1,
              },
            },
          ],
        },
      }),
    });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages,
      held: debtHeld({ text: DEBT_DOCUMENT }),
    });

    expect({ writes: ran.writes, written: ran.written }).toEqual({
      writes: [[{ text: "" }]],
      written: [],
    });
  });

  it("writes the debt an inline disable needs on its check and file, counting the disable as its one finding, printing it recorded", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const inlineDisable = createInlineDisable({ fileA: fileA.value });
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages: createNativeHoldingStages({
        fileA: fileA.value,
        reportParts,
        edition: firstEdition.value,
        nativeExceptions: [inlineDisable],
      }),
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits }).toEqual({
      writes: [
        [
          {
            text: "claimed-type#cast-expressions recorded src/a.ts\n",
          },
        ],
      ],
      exits: [[{ code: 0 }]],
    });
    expect(ran.written).toEqual([
      [{ path: "/repo/hone-records/debt/claimed-type.json", text: ONE_FINDING_DEBT_DOCUMENT }],
    ]);
  });

  it("prints one line for a finding and an inline disable on the same check and file", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const cast = createCast({ fileA: fileA.value });
    const inlineDisable = createInlineDisable({ fileA: fileA.value });
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createStubStages({
      fileA: fileA.value,
      reportParts,
      edition: firstEdition.value,
      engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
        outcome: "ok",
        value: [
          {
            ...runOf({ fileA: fileA.value, hits: [cast] }),
            nativeExceptions: [inlineDisable],
            coverableKinds: ["config-override", "inline-disable"],
          },
        ],
      }),
    });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages,
      held: nothingHeld(),
    });

    expect(ran.writes).toEqual([
      [
        {
          text: "claimed-type#cast-expressions recorded src/a.ts\n",
        },
      ],
    ]);
  });

  it("writes nothing and names what to do instead for each exception no debt can hold", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const suppressions = createRepoPath("eslint-suppressions.json");
    assert(suppressions.outcome === "ok");
    const packageFile = createRepoPath("package.json");
    assert(packageFile.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createNativeHoldingStages({
      fileA: fileA.value,
      reportParts,
      edition: firstEdition.value,
      nativeExceptions: [
        {
          ruleSet: "hone",
          kind: "ignore",
          check: "claimed-type#cast-expressions",
          file: fileA.value,
        },
        {
          ruleSet: "hone",
          kind: "inline-rule-config",
          check: "claimed-type#cast-expressions",
          file: fileA.value,
          line: 4,
          text: '/* eslint hone/claimed-type#cast-expressions: "off" */',
        },
        {
          ruleSet: "hone",
          kind: "suppression-entry",
          check: "claimed-type#cast-expressions",
          file: fileA.value,
          location: suppressions.value,
        },
        createCommandLineOption({ location: packageFile.value }),
      ],
    });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages,
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits }).toEqual({
      writes: [
        [
          {
            text: `claimed-type#cast-expressions unrecordable package.json: a lint-script option weakens the script's whole run, so no record can cover it; remove it from the script
claimed-type#cast-expressions unrecordable src/a.ts: an ESLint ignore leaves the file out of the team's lint run, which no record can hold; Hone's run checked the file and recorded what it found there as debt, so what is left is the ignore: remove it, or, if the file is generated or vendored and not yours to hold to the checks, list it in exclude in hone.config.json so Hone's setting and the team's ignore agree
claimed-type#cast-expressions unrecordable src/a.ts: a comment that sets a rule's configuration changes what the rule checks, which no record can hold; remove the comment
claimed-type#cast-expressions unrecordable src/a.ts: an entry in the suppressions file hides a finding from the team's lint run, which no record can hold; Hone's run still finds it and records it as debt, so remove the entry from the suppressions file
`,
          },
        ],
      ],
      exits: [[{ code: 0 }]],
    });
    expect(ran.written).toEqual([]);
  });

  it("never writes debt for a config override, naming the override as unrecordable and printing no project line", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createNativeHoldingStages({
      fileA: fileA.value,
      reportParts,
      edition: firstEdition.value,
      nativeExceptions: [
        {
          ruleSet: "hone",
          kind: "config-override",
          check: "claimed-type#cast-expressions",
          file: fileA.value,
        },
      ],
    });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages,
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits }).toEqual({
      writes: [
        [
          {
            text: "claimed-type#cast-expressions unrecordable src/a.ts: an override in the ESLint configuration turns the check down for this file, which no record can hold; where debt holds the check the projection already turns it off, so remove the override or narrow it to the files that need it\n",
          },
        ],
      ],
      exits: [[{ code: 0 }]],
    });
    expect(ran.written).toEqual([]);
  });

  it("gives a script option the advice that matches why Hone could not judge it", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const packageFile = createRepoPath("package.json");
    assert(packageFile.outcome === "ok");
    const wrapped: BoundCheckException = {
      ...createCommandLineOption({ location: packageFile.value }),
      cause: { kind: "wrapped", command: "eslint", wrapper: "env" },
    };

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages: createNativeHoldingStages({
        fileA: fileA.value,
        reportParts,
        edition: firstEdition.value,
        nativeExceptions: [wrapped],
      }),
      held: nothingHeld(),
    });

    expect(ran.writes).toEqual([
      [
        {
          text: 'claimed-type#cast-expressions unrecordable package.json: "env" comes before eslint and is neither a package runner nor a NAME=value setting, so Hone cannot tell what the option does to the files under check; put only package runners and NAME=value settings before eslint\n',
        },
      ],
    ]);
  });

  it("records a touched file's inline disable as debt", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const inlineDisable = createInlineDisable({ fileA: fileA.value });
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createNativeHoldingStages({
      fileA: fileA.value,
      reportParts,
      edition: firstEdition.value,
      nativeExceptions: [inlineDisable],
    });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages: {
        ...stages,
        touched: createTouchedStage({
          touched: { measured: "yes", paths: new Set([fileA.value]) },
        }),
      },
      held: nothingHeld(),
    });

    expect(ran.writes).toEqual([[{ text: "claimed-type#cast-expressions recorded src/a.ts\n" }]]);
  });

  it("prints the load failure line and exits 2 when a stage fails", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createStubStages({
      fileA: fileA.value,
      reportParts,
      edition: firstEdition.value,
      settings: vi
        .fn<VersionTwoStages["settings"]>()
        .mockReturnValue({ outcome: "failed", error: CONFIG_ABSENT }),
    });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages,
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits }).toEqual({
      writes: [[{ text: CONFIG_ABSENT_LINE }]],
      exits: [[{ code: 2 }]],
    });
  });

  it("refuses naming the project command, and writes no debt, when the projection is out of date", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const cast = createCast({ fileA: fileA.value });
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages: createStubStages({
        fileA: fileA.value,
        reportParts,
        edition: firstEdition.value,
        engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
          outcome: "ok",
          value: [
            {
              ...runOf({ fileA: fileA.value, hits: [cast] }),
              projection: "out-of-date",
              projectionFile: projectionFile.value,
            },
          ],
        }),
      }),
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits, written: ran.written }).toEqual({
      writes: [
        [
          {
            text: "load failure: projection-stale eslint out-of-date: hone.eslint.mjs differs from what hone project writes now; run npm exec --no -- hone project --repo ../repo and commit every file it writes\n",
          },
        ],
      ],
      exits: [[{ code: 2 }]],
      written: [],
    });
  });

  it("lowers the count of debt its file now holds fewer findings for, with no finding to record, printing the new count and no project step", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFile = createRepoPath(DEBT_RECORD_FILE);
    assert(debtFile.outcome === "ok");
    const heldDebt = createHeldDebt({ fileA: fileA.value, debtFile: debtFile.value });
    const cast = createCast({ fileA: fileA.value });
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const counted: PlacedRecord = {
      place: heldDebt.place,
      record: {
        kind: "debt",
        symptom: CLAIMED_TYPE,
        reach: WHOLE_SYMPTOM,
        file: fileA.value,
        holding: { held: "stated" },
        findings: 3,
      },
    };
    const stages = createStubStages({
      fileA: fileA.value,
      reportParts,
      edition: firstEdition.value,
      records: vi
        .fn<VersionTwoStages["records"]>()
        .mockReturnValue({ outcome: "ok", value: { ...NO_RECORDS, records: [counted] } }),
      engines: vi
        .fn<VersionTwoStages["engines"]>()
        .mockResolvedValue({ outcome: "ok", value: [runOf({ fileA: fileA.value, hits: [cast] })] }),
    });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages,
      held: debtHeld({
        text: '{\n  "version": 2,\n  "records": [\n    {\n      "answers": "claimed-type",\n      "file": "src/a.ts",\n      "findings": 3\n    }\n  ]\n}\n',
      }),
    });

    expect({ writes: ran.writes, exits: ran.exits, written: ran.written }).toEqual({
      writes: [[{ text: "claimed-type counted src/a.ts: 1 finding\n" }]],
      exits: [[{ code: 0 }]],
      written: [
        [
          {
            path: "/repo/hone-records/debt/claimed-type.json",
            text: '{\n  "version": 2,\n  "records": [\n    {\n      "answers": "claimed-type",\n      "file": "src/a.ts",\n      "findings": 1\n    }\n  ]\n}\n',
          },
        ],
      ],
    });
  });

  it("names a check whose total across the changed files grew past landing under no-new-findings, and the count it leaves on the touched file, writing nothing", async () => {
    assert(areRepoPaths(DEBT_PATHS));
    const { fileA, recordsFolder, debtFile } = DEBT_PATHS;
    const cast = createCast({ fileA });
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const landing = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(landing.outcome === "ok");
    const printed =
      "claimed-type#cast-expressions left src/a.ts: counts 1, this run answers 2 with it; this change touches the file, so its findings are held to the landing count\nclaimed-type#cast-expressions in src/a.ts: landing 1, observed 2; remove 1; under no-new-findings no debt is recorded past the landing total\n";
    const debt: PlacedRecord = {
      place: { file: debtFile, index: 0 },
      record: {
        kind: "debt",
        symptom: CLAIMED_TYPE,
        reach: { reaches: "one-check", check: CAST_CHECK },
        file: fileA,
        holding: { held: "stated" },
        findings: 1,
      },
    };
    const stages = createStubStages({
      fileA,
      reportParts,
      edition: firstEdition.value,
      settings: createSettingsStage({
        reportParts,
        forfeiture: "no-new-findings",
        edition: firstEdition.value,
      }),
      records: () => ({
        outcome: "ok",
        value: { ...NO_RECORDS, records: [debt], base: { measured: "yes", placements: [debt] } },
      }),
      engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
        outcome: "ok",
        value: [runOf({ fileA, hits: [cast, { ...cast, anchor: { line: 9, column: 2 } }] })],
      }),
      touched: vi.fn<VersionTwoStages["touched"]>().mockReturnValue({
        measured: "pinned-ancestor",
        paths: new Set([fileA]),
        landingRevision: landing.value,
      }),
    });

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoRecordDebtCommandOf,
      arguments: ["--repo", "/repo", "--base-revision", landing.value],
      stages,
      held: debtHeld({ text: ONE_FINDING_DEBT_DOCUMENT }),
    });

    expect({ writes: ran.writes, exits: ran.exits, written: ran.written }).toEqual({
      writes: [[{ text: printed }]],
      exits: [[{ code: 0 }]],
      written: [],
    });
  });

  it("records with no base option and no target key, asking git for no commit", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoRecordDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages: createStubStages({ fileA: fileA.value, reportParts, edition: firstEdition.value }),
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits, readCommit: ran.readCommit.mock.calls }).toEqual(
      {
        writes: [[{ text: "claimed-type#cast-expressions recorded src/a.ts\n" }]],
        exits: [[{ code: 0 }]],
        readCommit: [],
      },
    );
  });

  it("prints an arguments-invalid line and builds no stages when the arguments are not readable", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoRecordDebtCommandOf,
      arguments: ["--repo"],
      stages: createStubStages({ fileA: fileA.value, reportParts, edition: firstEdition.value }),
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits }).toEqual({
      writes: [[{ text: ARGUMENTS_INVALID_LINE }]],
      exits: [[{ code: 2 }]],
    });
    expect(ran.stagesOver).not.toHaveBeenCalled();
  });
});

describe("versionTwoPruneDebtCommandOf", () => {
  const createHeldDebtStages = (request: {
    readonly fileA: RepoPath;
    readonly debtFile: RepoPath;
    readonly edition: Edition;
    readonly reportParts: { readonly catalogue: SymptomCatalogue };
  }) =>
    createStubStages({
      fileA: request.fileA,
      edition: request.edition,
      reportParts: request.reportParts,
      records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({
        outcome: "ok",
        value: { ...NO_RECORDS, records: [createHeldDebt(request)] },
      }),
      engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
        outcome: "ok",
        value: [
          {
            ...runOf({ hits: [], fileA: request.fileA }),
            coverage: { kind: "scoped", candidateFiles: [request.fileA], inapplicable: [] },
            measured: [
              {
                check: "claimed-type#cast-expressions",
                file: request.fileA,
                ruleSet: TOOL_RULE_SET,
              },
            ],
          },
        ],
      }),
    });

  it("removes the debt the run shows stale, printing each debt removed, and deletes the emptied records file", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFile = createRepoPath(DEBT_RECORD_FILE);
    assert(debtFile.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages: createHeldDebtStages({
        fileA: fileA.value,
        debtFile: debtFile.value,
        edition: firstEdition.value,
        reportParts,
      }),
      held: debtHeld({
        text: '{\n  "version": 2,\n  "records": [\n    {\n      "answers": "claimed-type",\n      "file": "src/a.ts"\n    }\n  ]\n}\n',
      }),
    });

    expect({ writes: ran.writes, exits: ran.exits }).toEqual({
      writes: [[{ text: "claimed-type removed src/a.ts: stale\n" }]],
      exits: [[{ code: 0 }]],
    });
    expect(ran.written).toEqual([]);
  });

  it("writes the projection after removing debt, printing each projection file it removed after the debt", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFile = createRepoPath(DEBT_RECORD_FILE);
    assert(debtFile.outcome === "ok");
    const shopProjection = createRepoPath("packages/shop/hone.eslint.mjs");
    assert(shopProjection.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = {
      ...createHeldDebtStages({
        fileA: fileA.value,
        debtFile: debtFile.value,
        edition: firstEdition.value,
        reportParts,
      }),
      projections: vi.fn<VersionTwoStages["projections"]>().mockResolvedValue({
        outcome: "ok",
        value: [{ kind: "remove", file: shopProjection.value }],
      }),
    };

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages,
      held: debtHeld({
        text: '{\n  "version": 2,\n  "records": [\n    {\n      "answers": "claimed-type",\n      "file": "src/a.ts"\n    }\n  ]\n}\n',
      }),
    });

    expect({ writes: ran.writes, exits: ran.exits, removed: ran.removed }).toEqual({
      writes: [
        [
          {
            text: "claimed-type removed src/a.ts: stale\npackages/shop/hone.eslint.mjs removed\n",
          },
        ],
      ],
      exits: [[{ code: 0 }]],
      removed: [
        [{ path: "/repo/hone-records/debt/claimed-type.json" }],
        [{ path: "/repo/packages/shop/hone.eslint.mjs" }],
      ],
    });
  });

  it("writes no projection when it removes nothing", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projections = vi
      .fn<VersionTwoStages["projections"]>()
      .mockResolvedValue({ outcome: "ok", value: [] });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages: createStubStages({
        fileA: fileA.value,
        reportParts,
        edition: firstEdition.value,
        projections,
      }),
      held: nothingHeld(),
    });

    expect({
      writes: ran.writes,
      exits: ran.exits,
      projected: projections.mock.calls.length,
    }).toEqual({
      writes: [[{ text: "" }]],
      exits: [[{ code: 0 }]],
      projected: 0,
    });
  });

  it("lowers the count of debt its file now holds fewer findings for, printing the new count", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFile = createRepoPath(DEBT_RECORD_FILE);
    assert(debtFile.outcome === "ok");
    const heldDebt = createHeldDebt({ fileA: fileA.value, debtFile: debtFile.value });
    const cast = createCast({ fileA: fileA.value });
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const counted: PlacedRecord = {
      place: heldDebt.place,
      record: {
        kind: "debt",
        symptom: CLAIMED_TYPE,
        reach: WHOLE_SYMPTOM,
        file: fileA.value,
        holding: { held: "stated" },
        findings: 3,
      },
    };
    const stages = createStubStages({
      fileA: fileA.value,
      reportParts,
      edition: firstEdition.value,
      records: vi
        .fn<VersionTwoStages["records"]>()
        .mockReturnValue({ outcome: "ok", value: { ...NO_RECORDS, records: [counted] } }),
      engines: vi
        .fn<VersionTwoStages["engines"]>()
        .mockResolvedValue({ outcome: "ok", value: [runOf({ fileA: fileA.value, hits: [cast] })] }),
    });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages,
      held: debtHeld({
        text: '{\n  "version": 2,\n  "records": [\n    {\n      "answers": "claimed-type",\n      "file": "src/a.ts",\n      "findings": 3\n    }\n  ]\n}\n',
      }),
    });

    expect({ writes: ran.writes, exits: ran.exits, written: ran.written }).toEqual({
      writes: [[{ text: "claimed-type counted src/a.ts: 1 finding\n" }]],
      exits: [[{ code: 0 }]],
      written: [
        [
          {
            path: "/repo/hone-records/debt/claimed-type.json",
            text: '{\n  "version": 2,\n  "records": [\n    {\n      "answers": "claimed-type",\n      "file": "src/a.ts",\n      "findings": 1\n    }\n  ]\n}\n',
          },
        ],
      ],
    });
  });

  it("raises a count written as 0 on an untouched file to what the run answers, printing it raised", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFile = createRepoPath(DEBT_RECORD_FILE);
    assert(debtFile.outcome === "ok");
    const heldDebt = createHeldDebt({ fileA: fileA.value, debtFile: debtFile.value });
    const inlineDisable = createInlineDisable({ fileA: fileA.value });
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const counted: PlacedRecord = {
      place: heldDebt.place,
      record: {
        kind: "debt",
        symptom: CLAIMED_TYPE,
        reach: WHOLE_SYMPTOM,
        file: fileA.value,
        holding: { held: "stated" },
        findings: 0,
      },
    };
    const stages = createStubStages({
      fileA: fileA.value,
      reportParts,
      edition: firstEdition.value,
      records: vi
        .fn<VersionTwoStages["records"]>()
        .mockReturnValue({ outcome: "ok", value: { ...NO_RECORDS, records: [counted] } }),
      engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
        outcome: "ok",
        value: [
          {
            ...runHoldingNatives({ fileA: fileA.value, nativeExceptions: [inlineDisable] }),
            measured: [{ check: inlineDisable.check, file: fileA.value, ruleSet: TOOL_RULE_SET }],
          },
        ],
      }),
    });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages,
      held: debtHeld({
        text: '{\n  "version": 2,\n  "records": [\n    {\n      "answers": "claimed-type",\n      "file": "src/a.ts",\n      "findings": 0\n    }\n  ]\n}\n',
      }),
    });

    expect({ writes: ran.writes, exits: ran.exits }).toEqual({
      writes: [
        [
          {
            text: "claimed-type raised src/a.ts: from 0 to 1 finding on a file this change does not touch\n",
          },
        ],
      ],
      exits: [[{ code: 0 }]],
    });
  });

  const runPruneWhileEngineRan = async (request: {
    readonly fileA: RepoPath;
    readonly debtFile: RepoPath;
    readonly recordsFolder: RepoPath;
    readonly run: NamedEngineRun;
    readonly edition: Edition;
    readonly reportParts: { readonly catalogue: SymptomCatalogue };
  }) => {
    const ran = await runCommandHandler({
      recordsFolder: request.recordsFolder,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages: createStubStages({
        fileA: request.fileA,
        reportParts: request.reportParts,
        edition: request.edition,
        records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({
          outcome: "ok",
          value: { ...NO_RECORDS, records: [createHeldDebt(request)] },
        }),
        engines: vi
          .fn<VersionTwoStages["engines"]>()
          .mockResolvedValue({ outcome: "ok", value: [request.run] }),
      }),
      held: debtHeld({ text: DEBT_DOCUMENT }),
    });
    return { writes: ran.writes, exits: ran.exits, removed: ran.removed };
  };

  it("keeps the debt, printing nothing, when the engine measuring its check was not in effect, since nothing was measured to show it stale", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFile = createRepoPath(DEBT_RECORD_FILE);
    assert(debtFile.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const pruned = await runPruneWhileEngineRan({
      fileA: fileA.value,
      debtFile: debtFile.value,
      recordsFolder: recordsFolder.value,
      reportParts,
      edition: firstEdition.value,
      run: {
        ...runOf({ fileA: fileA.value, hits: [] }),
        projection: "not-included",
        recovery: { kind: "engine-instructions", detail: "the projected rules must come last" },
        projectionFile: projectionFile.value,
      },
    });

    expect(pruned).toEqual({
      writes: [[{ text: "" }]],
      exits: [[{ code: 0 }]],
      removed: [],
    });
  });

  it("refuses, keeping the debt, when a package slice is missing, naming the project command that writes it", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFile = createRepoPath(DEBT_RECORD_FILE);
    assert(debtFile.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const sliceFile = createRepoPath("packages/a/hone.eslint.mjs");
    assert(sliceFile.outcome === "ok");
    const missingSlice: ChecksSliceProblem = {
      file: sliceFile.value,
      state: "missing",
    };

    const pruned = await runPruneWhileEngineRan({
      fileA: fileA.value,
      debtFile: debtFile.value,
      recordsFolder: recordsFolder.value,
      reportParts,
      edition: firstEdition.value,
      run: { ...runOf({ fileA: fileA.value, hits: [] }), slices: [missingSlice] },
    });

    expect(pruned).toEqual({
      writes: [
        [
          {
            text: "load failure: projection-stale eslint missing packages/a/hone.eslint.mjs: that slice is not written; run npm exec --no -- hone project --repo ../repo and commit every file it writes\n",
          },
        ],
      ],
      exits: [[{ code: 2 }]],
      removed: [],
    });
  });

  it("removes the debt on a file no longer in the tree, with no base revision, since nothing is left to measure", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFile = createRepoPath(DEBT_RECORD_FILE);
    assert(debtFile.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const heldDebt = createHeldDebt({ fileA: fileA.value, debtFile: debtFile.value });
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages: createUnmeasuredStages({
        fileA: fileA.value,
        projectionFile: projectionFile.value,
        reportParts,
        edition: firstEdition.value,
        records: vi
          .fn<VersionTwoStages["records"]>()
          .mockReturnValue({ outcome: "ok", value: { ...NO_RECORDS, records: [heldDebt] } }),
        renamed: vi
          .fn<VersionTwoStages["renamed"]>()
          .mockReturnValue({ measured: "yes", renamed: new Map() }),
        touched: vi
          .fn<VersionTwoStages["touched"]>()
          .mockReturnValue({ measured: "no", base: { state: "not-given" } }),
      }),
      held: debtHeld({ text: DEBT_DOCUMENT }),
    });

    expect({ writes: ran.writes, exits: ran.exits, removed: ran.removed }).toEqual({
      writes: [
        [
          {
            text: "claimed-type removed src/a.ts: stale, its file is no longer in the repository\n",
          },
        ],
      ],
      exits: [[{ code: 0 }]],
      removed: [[{ path: "/repo/hone-records/debt/claimed-type.json" }]],
    });
  });

  it("removes an authorised location on a file no longer in the tree, printing it as an authorised location", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const staleFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
    assert(staleFile.outcome === "ok");
    const stale: PlacedRecord = {
      place: { file: staleFile.value, index: 0 },
      record: {
        kind: "authorised-location",
        symptom: CLAIMED_TYPE,
        reach: { reaches: "one-check", check: CAST_CHECK },
        file: fileA.value,
        holding: {
          held: "carried",
          entry: {},
          lacks: [],
          standing: { judgement: "established" },
          binding: {},
        },
      },
    };

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages: createUnmeasuredStages({
        fileA: fileA.value,
        projectionFile: projectionFile.value,
        reportParts,
        edition: firstEdition.value,
        records: () => ({ outcome: "ok", value: { ...NO_RECORDS, records: [stale] } }),
        touched: () => ({ measured: "no", base: { state: "not-given" } }),
      }),
      held: authorisedLocationHeld({
        text: '{\n  "version": 2,\n  "records": [\n    {\n      "answers": "claimed-type#cast-expressions",\n      "file": "src/a.ts"\n    }\n  ]\n}\n',
      }),
    });

    expect({ writes: ran.writes, exits: ran.exits, removed: ran.removed }).toEqual({
      writes: [
        [
          {
            text: "claimed-type#cast-expressions authorised-location src/a.ts carried removed: stale, its file is no longer in the repository\n",
          },
        ],
      ],
      exits: [[{ code: 0 }]],
      removed: [[{ path: "/repo/hone-records/authorised-locations/claimed-type.json" }]],
    });
  });

  it("removes the debt on a file the settings exclude, saying its file is excluded, as it did before engines reported what they measured", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFile = createRepoPath(DEBT_RECORD_FILE);
    assert(debtFile.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const heldDebt = createHeldDebt({ fileA: fileA.value, debtFile: debtFile.value });
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const settings = createSettingsReading({
      reportParts,
      edition: firstEdition.value,
      forfeiture: "this-run",
    });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages: createUnmeasuredStages({
        fileA: fileA.value,
        projectionFile: projectionFile.value,
        reportParts,
        edition: firstEdition.value,
        settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
          outcome: "ok",
          value: { ...settings, selection: { ...settings.selection, excluded: [fileA.value] } },
        }),
        records: vi
          .fn<VersionTwoStages["records"]>()
          .mockReturnValue({ outcome: "ok", value: { ...NO_RECORDS, records: [heldDebt] } }),
      }),
      held: debtHeld({ text: DEBT_DOCUMENT }),
    });

    expect({ writes: ran.writes, exits: ran.exits, removed: ran.removed }).toEqual({
      writes: [
        [
          {
            text: "claimed-type removed src/a.ts: stale, its file is excluded by the settings\n",
          },
        ],
      ],
      exits: [[{ code: 0 }]],
      removed: [[{ path: "/repo/hone-records/debt/claimed-type.json" }]],
    });
  });

  it("removes the debt once the engine measured its check at its file and found nothing", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFile = createRepoPath(DEBT_RECORD_FILE);
    assert(debtFile.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const measured: NamedEngineRun = {
      ...runOf({ fileA: fileA.value, hits: [] }),
      measured: [
        { check: "claimed-type#cast-expressions", file: fileA.value, ruleSet: TOOL_RULE_SET },
      ],
    };

    const pruned = await runPruneWhileEngineRan({
      fileA: fileA.value,
      debtFile: debtFile.value,
      recordsFolder: recordsFolder.value,
      reportParts,
      edition: firstEdition.value,
      run: measured,
    });

    expect(pruned).toEqual({
      writes: [[{ text: "claimed-type removed src/a.ts: stale\n" }]],
      exits: [[{ code: 0 }]],
      removed: [[{ path: "/repo/hone-records/debt/claimed-type.json" }]],
    });
  });

  it("measures the change only when debt is held, as the check does, and prints nothing when none is shown", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createStubStages({
      fileA: fileA.value,
      reportParts,
      edition: firstEdition.value,
    });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages,
      held: nothingHeld(),
    });

    const measuredCall = vi.mocked(stages.touched).mock.calls[0];
    assert.isDefined(measuredCall);
    const [measured] = measuredCall;

    expect({ writes: ran.writes, exits: ran.exits, scope: measured.scope }).toEqual({
      writes: [[{ text: "" }]],
      exits: [[{ code: 0 }]],
      scope: { forfeiture: "this-run", measuring: "when-debt-held" },
    });
  });

  it("heads what it prints with the branch point of the target it is given", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const givenCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(givenCommit.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const held = nothingHeld();
    const readCommit = vi.fn<GitCommitPort["readCommit"]>().mockReturnValue({
      outcome: "ok",
      value: givenCommit.value,
    });
    const readMergeBase = vi.fn<GitCommitPort["readMergeBase"]>().mockReturnValue({
      outcome: "ok",
      value: baseCommit.value,
    });
    const process = {
      arguments: ["--repo", "/repo", "--target", "origin/main"],
      writeOut: vi.fn<ProcessPort["writeOut"]>(),
      writeError: vi.fn<ProcessPort["writeError"]>(),
      exitWith: vi.fn<ProcessPort["exitWith"]>(),
    };
    const command = versionTwoPruneDebtCommandOf({
      namedEngine: { load: vi.fn() },
      gitCommit: { readCommit, readMergeBase },
      gitTree: gitTreeStub(),
      directory: held.directory,
      fileRemoval: held.fileRemoval,
      recordsSourceOf: (request) =>
        createRecordsFolder({ ...request, recordsFolder: recordsFolder.value }),
      settingsSourcesOf: createSettingsSources,
      stagesOver: vi
        .fn<StagesOver>()
        .mockReturnValue(
          createStubStages({ fileA: fileA.value, reportParts, edition: firstEdition.value }),
        ),
      recordsFolder: recordsFolder.value,
      recordsReader: createRecordsReader({ recordsFolder: recordsFolder.value }),
      recordsEditor,
    });

    await command(createCommandRequest({ process, fileText: held.fileText }));

    expect({ writes: process.writeOut.mock.calls, exits: process.exitWith.mock.calls }).toEqual({
      writes: [
        [
          {
            text: "base: ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e (branch point with origin/main)\n",
          },
        ],
      ],
      exits: [[{ code: 0 }]],
    });
  });

  it("removes each exclude entry that matches no tracked file from the settings file, printing each entry removed", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createStubStages({
      fileA: fileA.value,
      reportParts,
      edition: firstEdition.value,
      tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
        outcome: "ok",
        value: {
          tree: { tracked: [fileA.value], unchecked: [], declaredConfigRoots: [] },
          nestedRepositories: [],
          unmatchedExcludes: [dist.value],
          unmatchedFixtures: [],
          fixtureFiles: [],
        },
      }),
    });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages,
      held: recordsFolderPorts({
        exists: "absent",
        folders: [],
        files: [],
        text: '{ "version": 2, "exclude": ["dist", "src/vendored"] }',
      }),
    });

    expect({ writes: ran.writes, exits: ran.exits, written: ran.written }).toEqual({
      writes: [
        [{ text: "hone.config.json exclude dist removed: stale, it matches no tracked file\n" }],
      ],
      exits: [[{ code: 0 }]],
      written: [
        [{ path: "/repo/hone.config.json", text: '{ "version": 2, "exclude": ["src/vendored"] }' }],
      ],
    });
  });

  it("names no exclude entry as removed, prints the settings file's write failure, and exits 2, when the settings file cannot be written", async () => {
    const paths = { fileA: FILE_A, recordsFolder: RECORDS_FOLDER };
    assert(areRepoPaths(paths));
    const { fileA, recordsFolder } = paths;
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createStubStages({
      fileA,
      reportParts: createReport(),
      edition: firstEdition.value,
      tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
        outcome: "ok",
        value: {
          tree: { tracked: [fileA], unchecked: [], declaredConfigRoots: [] },
          nestedRepositories: [],
          unmatchedExcludes: [dist.value],
          unmatchedFixtures: [],
          fixtureFiles: [],
        },
      }),
    });
    const held = recordsFolderPorts({
      exists: "absent",
      folders: [],
      files: [],
      text: '{ "version": 2, "exclude": ["dist"] }',
    });
    vi.mocked(held.fileText.write).mockReturnValue({
      outcome: "failed",
      error: { kind: "unwritable", path: "/repo/hone.config.json", detail: "EACCES" },
    });

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages,
      held,
    });

    expect({ writes: ran.writes, exits: ran.exits }).toEqual({
      writes: [
        [
          {
            text: expect.stringMatching(
              /^load failure: file-unwritable \/repo\/hone\.config\.json\b.*\bEACCES\b/su,
            ),
          },
        ],
      ],
      exits: [[{ code: 2 }]],
    });
  });

  it("removes each fixtures entry that matches no folder the run checks from the settings file, printing each entry removed", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createStubStages({
      fileA: fileA.value,
      reportParts,
      edition: firstEdition.value,
      tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
        outcome: "ok",
        value: {
          tree: { tracked: [fileA.value], unchecked: [], declaredConfigRoots: [] },
          nestedRepositories: [],
          unmatchedExcludes: [],
          unmatchedFixtures: ["test-data"],
          fixtureFiles: [],
        },
      }),
    });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages,
      held: recordsFolderPorts({
        exists: "absent",
        folders: [],
        files: [],
        text: '{ "version": 2, "fixtures": ["test-data"] }',
      }),
    });

    expect({ writes: ran.writes, exits: ran.exits, written: ran.written }).toEqual({
      writes: [
        [{ text: expect.stringMatching(/^hone\.config\.json fixtures test-data removed\b/u) }],
      ],
      exits: [[{ code: 0 }]],
      written: [[{ path: "/repo/hone.config.json", text: '{ "version": 2, "fixtures": [] }' }]],
    });
  });

  it("measures from the landing commit it is given under no-new-findings", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createStubStages({
      fileA: fileA.value,
      reportParts,
      edition: firstEdition.value,
    });
    const landing = "1234567890abcdef1234567890abcdef12345678";

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo", "--forfeiture", "no-new-findings", "--base-revision", landing],
      stages,
      held: nothingHeld(),
    });

    const measuredCall = vi.mocked(stages.touched).mock.calls[0];
    assert.isDefined(measuredCall);
    const [measured] = measuredCall;

    expect({ writes: ran.writes, exits: ran.exits, scope: measured.scope }).toEqual({
      writes: [[{ text: "" }]],
      exits: [[{ code: 0 }]],
      scope: { forfeiture: "no-new-findings" },
    });
  });

  it("refuses no-new-findings given a branch name as its base, measuring nothing", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createStubStages({
      fileA: fileA.value,
      reportParts,
      edition: firstEdition.value,
    });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoPruneDebtCommandOf,
      arguments: [
        "--repo",
        "/repo",
        "--forfeiture",
        "no-new-findings",
        "--base-revision",
        "origin/main",
      ],
      stages,
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits }).toEqual({
      writes: [
        [
          {
            text: "load failure: landing-revision-required no-new-findings holds debt to its count at the landing commit; give --target the branch this change lands on, such as origin/main, in place of any --base-revision\n",
          },
        ],
      ],
      exits: [[{ code: 2 }]],
    });
    expect(stages.engines).not.toHaveBeenCalled();
  });

  it("prints the load failure line and exits 2 when a stage fails", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createStubStages({
      fileA: fileA.value,
      reportParts,
      edition: firstEdition.value,
      records: vi
        .fn<VersionTwoStages["records"]>()
        .mockReturnValue({ outcome: "failed", error: CONFIG_ABSENT }),
    });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages,
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits }).toEqual({
      writes: [[{ text: CONFIG_ABSENT_LINE }]],
      exits: [[{ code: 2 }]],
    });
  });

  it("prints an arguments-invalid line and builds no stages when the arguments are not readable", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo"],
      stages: createStubStages({ fileA: fileA.value, reportParts, edition: firstEdition.value }),
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits }).toEqual({
      writes: [[{ text: ARGUMENTS_INVALID_LINE }]],
      exits: [[{ code: 2 }]],
    });
    expect(ran.stagesOver).not.toHaveBeenCalled();
  });
});

const ACCEPTED_ROOT_CAUSE =
  "Older tools still carry patterns written before the monorepo move gave them shared value types.";

const ROOT_EVIDENCE =
  "`git grep -n slugPattern tools/` today still returns tools/audit/name-matcher.ts:14 and no import from packages/values.";

const OWNER = "capture 01a0b421";

const ACCEPTED_ARGUMENTS = createAuthoriseArguments({
  repo: "/repo",
  answers: "claimed-type#cast-expressions",
  rootCause: ACCEPTED_ROOT_CAUSE,
  rootEvidence: ROOT_EVIDENCE,
  owner: OWNER,
});

const REPOINTED_ARGUMENTS = [
  ...createAuthoriseArguments({
    repo: "/repo",
    answers: "claimed-type#cast-expressions",
    rootCause: ACCEPTED_ROOT_CAUSE,
    rootEvidence:
      "`git grep -n slugPattern tools/` today still returns tools/audit/name-matcher.ts:16 and no import from packages/values.",
    owner: OWNER,
  }),
  "--repoint",
];

describe("versionTwoAuthoriseCommandOf", () => {
  it("reads the catalogue and the settings, never running the engines", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createStubStages({
      fileA: fileA.value,
      reportParts,
      edition: firstEdition.value,
    });

    await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoAuthoriseCommandOf,
      arguments: ACCEPTED_ARGUMENTS,
      stages,
      held: nothingHeld(),
    });

    expect(stages.catalogue).toHaveBeenCalled();
    expect(stages.settings).toHaveBeenCalled();
    expect(stages.engines).not.toHaveBeenCalled();
  });

  it("writes a team's location under the team's records folder and prints its address after the rule set", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const teamRuleSet = { name: acme.value };
    const teamCast: Symptom = { ...CLAIMED_TYPE, ruleSet: teamRuleSet, name: "team-cast" };
    const toolCatalogue = { ruleSet: TOOL_RULE_SET, catalogue: reportParts.catalogue };
    const externalCatalogues = [
      {
        ruleSet: teamRuleSet,
        catalogue: { ...reportParts.catalogue, symptoms: [teamCast], checks: [] },
      },
    ];

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoAuthoriseCommandOf,
      arguments: createAuthoriseArguments({
        repo: "/repo",
        answers: "acme/team-cast#casts",
        rootCause: ACCEPTED_ROOT_CAUSE,
        rootEvidence: ROOT_EVIDENCE,
        owner: OWNER,
      }),
      stages: createStubStages({
        fileA: fileA.value,
        reportParts,
        edition: firstEdition.value,
        settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
          outcome: "ok",
          value: {
            ...createSettingsReading({
              reportParts,
              edition: firstEdition.value,
              forfeiture: "this-run",
            }),
            content: createRuleContent({ catalogues: [toolCatalogue, ...externalCatalogues] }),
          },
        }),
      }),
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits }).toEqual({
      writes: [[{ text: "acme/team-cast#casts authorised src/a.ts\n" }]],
      exits: [[{ code: 0 }]],
    });
    expect(ran.written).toEqual([
      [
        {
          path: "/repo/hone-records/acme/authorised-locations/team-cast.json",
          text: expect.any(String),
        },
      ],
    ]);
  });

  it("writes the location for the symptom and file given, and prints it authorised, exit 0", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoAuthoriseCommandOf,
      arguments: ACCEPTED_ARGUMENTS,
      stages: createStubStages({ fileA: fileA.value, reportParts, edition: firstEdition.value }),
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits }).toEqual({
      writes: [[{ text: "claimed-type#cast-expressions authorised src/a.ts\n" }]],
      exits: [[{ code: 0 }]],
    });
    expect(ran.written).toEqual([
      [
        {
          path: "/repo/hone-records/authorised-locations/claimed-type.json",
          text: expect.stringContaining('"file": "src/a.ts"'),
        },
      ],
    ]);
  });

  it("writes the projection after writing the location, printing each projection file it wrote after the location", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projectionFile = createRepoPath("hone.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const projections = vi.fn<VersionTwoStages["projections"]>().mockResolvedValue({
      outcome: "ok",
      value: [{ kind: "write", file: projectionFile.value, text: "export default [];\n" }],
    });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoAuthoriseCommandOf,
      arguments: ACCEPTED_ARGUMENTS,
      stages: createStubStages({
        fileA: fileA.value,
        reportParts,
        edition: firstEdition.value,
        projections,
      }),
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits, written: ran.written }).toEqual({
      writes: [
        [{ text: "claimed-type#cast-expressions authorised src/a.ts\nhone.eslint.mjs written\n" }],
      ],
      exits: [[{ code: 0 }]],
      written: [
        [
          {
            path: "/repo/hone-records/authorised-locations/claimed-type.json",
            text: expect.any(String),
          },
        ],
        [{ path: "/repo/hone.eslint.mjs", text: "export default [];\n" }],
      ],
    });
  });

  it("keeps the location it wrote when the projection then fails, saying the projection is not written and naming project, exit 2", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projections = vi
      .fn<VersionTwoStages["projections"]>()
      .mockResolvedValue({ outcome: "failed", error: CONFIG_ABSENT });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoAuthoriseCommandOf,
      arguments: ACCEPTED_ARGUMENTS,
      stages: createStubStages({
        fileA: fileA.value,
        reportParts,
        edition: firstEdition.value,
        projections,
      }),
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits, written: ran.written }).toEqual({
      writes: [
        [
          {
            text: "claimed-type#cast-expressions authorised src/a.ts\nthe records above are written, but writing the projection failed: run npm exec --no -- hone project --repo ../repo once the failure below is fixed\nload failure: config-absent /repo holds no hone.config.json; give the folder that holds it, usually the repository root\n",
          },
        ],
      ],
      exits: [[{ code: 2 }]],
      written: [
        [
          {
            path: "/repo/hone-records/authorised-locations/claimed-type.json",
            text: expect.any(String),
          },
        ],
      ],
    });
  });

  it("prints the location already authorised, writing nothing, when the records hold it", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const first = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoAuthoriseCommandOf,
      arguments: ACCEPTED_ARGUMENTS,
      stages: createStubStages({ fileA: fileA.value, reportParts, edition: firstEdition.value }),
      held: nothingHeld(),
    });
    const firstWrite = first.written[0];
    assert.isDefined(firstWrite);

    const projections = vi.fn<VersionTwoStages["projections"]>();

    const second = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoAuthoriseCommandOf,
      arguments: ACCEPTED_ARGUMENTS,
      stages: createStubStages({
        fileA: fileA.value,
        reportParts,
        edition: firstEdition.value,
        projections,
      }),
      held: authorisedLocationHeld({ text: firstWrite[0].text }),
    });

    expect({
      writes: second.writes,
      written: second.written,
      projected: projections.mock.calls.length,
    }).toEqual({
      writes: [
        [
          {
            text: "claimed-type#cast-expressions already-authorised src/a.ts: hone-records/authorised-locations/claimed-type.json already holds this record\n",
          },
        ],
      ],
      written: [],
      projected: 0,
    });
  });

  it("with --repoint replaces the held location's evidence and prints it repointed", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const first = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoAuthoriseCommandOf,
      arguments: ACCEPTED_ARGUMENTS,
      stages: createStubStages({ fileA: fileA.value, reportParts, edition: firstEdition.value }),
      held: nothingHeld(),
    });
    const firstWrite = first.written[0];
    assert.isDefined(firstWrite);

    const repointed = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoAuthoriseCommandOf,
      arguments: REPOINTED_ARGUMENTS,
      stages: createStubStages({ fileA: fileA.value, reportParts, edition: firstEdition.value }),
      held: authorisedLocationHeld({ text: firstWrite[0].text }),
    });

    expect({ writes: repointed.writes, exits: repointed.exits }).toEqual({
      writes: [[{ text: "claimed-type#cast-expressions repointed src/a.ts\n" }]],
      exits: [[{ code: 0 }]],
    });
    expect(repointed.written).toEqual([
      [
        {
          path: "/repo/hone-records/authorised-locations/claimed-type.json",
          text: expect.stringContaining("name-matcher.ts:16"),
        },
      ],
    ]);
  });

  it("with --repoint refuses, writing nothing, when a field other than evidence differs", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const first = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoAuthoriseCommandOf,
      arguments: ACCEPTED_ARGUMENTS,
      stages: createStubStages({ fileA: fileA.value, reportParts, edition: firstEdition.value }),
      held: nothingHeld(),
    });
    const firstWrite = first.written[0];
    assert.isDefined(firstWrite);

    const refused = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoAuthoriseCommandOf,
      arguments: [
        ...createAuthoriseArguments({
          repo: "/repo",
          answers: "claimed-type#cast-expressions",
          rootCause: ACCEPTED_ROOT_CAUSE,
          rootEvidence: ROOT_EVIDENCE,
          owner: "capture 02b0c532",
        }),
        "--repoint",
      ],
      stages: createStubStages({ fileA: fileA.value, reportParts, edition: firstEdition.value }),
      held: authorisedLocationHeld({ text: firstWrite[0].text }),
    });

    expect({ writes: refused.writes, exits: refused.exits, written: refused.written }).toEqual({
      writes: [
        [{ text: "claimed-type#cast-expressions refused src/a.ts: whyChain.owner differs\n" }],
      ],
      exits: [[{ code: 0 }]],
      written: [],
    });
  });

  it("with --repoint prints the location not held, writing nothing, when the records hold none", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoAuthoriseCommandOf,
      arguments: REPOINTED_ARGUMENTS,
      stages: createStubStages({ fileA: fileA.value, reportParts, edition: firstEdition.value }),
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits, written: ran.written }).toEqual({
      writes: [[{ text: "claimed-type#cast-expressions not-held src/a.ts\n" }]],
      exits: [[{ code: 0 }]],
      written: [],
    });
  });

  it("prints each refusal and exits 0, writing nothing, when the form refuses the chain", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoAuthoriseCommandOf,
      arguments: createAuthoriseArguments({
        repo: "/repo",
        answers: "claimed-type#cast-expressions",
        rootCause: "no",
        rootEvidence: ROOT_EVIDENCE,
        owner: OWNER,
      }),
      stages: createStubStages({ fileA: fileA.value, reportParts, edition: firstEdition.value }),
      held: nothingHeld(),
    });

    expect(ran.exits).toEqual([[{ code: 0 }]]);
    expect(ran.writes).toEqual([
      [{ text: expect.stringMatching(/^claimed-type#cast-expressions refused src\/a\.ts: /) }],
    ]);
    expect(ran.written).toEqual([]);
  });

  it("prints the load failure line and exits 2 when the catalogue cannot be read", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createStubStages({
      fileA: fileA.value,
      reportParts,
      edition: firstEdition.value,
      catalogue: vi
        .fn<VersionTwoStages["catalogue"]>()
        .mockReturnValue({ outcome: "failed", error: CONFIG_ABSENT }),
    });

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoAuthoriseCommandOf,
      arguments: ACCEPTED_ARGUMENTS,
      stages,
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits }).toEqual({
      writes: [[{ text: CONFIG_ABSENT_LINE }]],
      exits: [[{ code: 2 }]],
    });
  });

  it("prints an arguments-invalid line and builds no stages when an option is missing a value", async () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const reportParts = createReport();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const ran = await runCommandHandler({
      recordsFolder: recordsFolder.value,
      handler: versionTwoAuthoriseCommandOf,
      arguments: ["--repo"],
      stages: createStubStages({ fileA: fileA.value, reportParts, edition: firstEdition.value }),
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits }).toEqual({
      writes: [[{ text: ARGUMENTS_INVALID_LINE }]],
      exits: [[{ code: 2 }]],
    });
    expect(ran.stagesOver).not.toHaveBeenCalled();
  });
});
