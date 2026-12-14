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
import type { TouchedSet } from "../domain/repository/touched-set.ts";
import type { ClauseAddress } from "../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../domain/rule-set/create-clause-address.ts";
import { createEdition } from "../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../domain/rule-set/create-rule-set-name.ts";
import type { Edition } from "../domain/rule-set/edition-types.ts";
import type { BoundCheckHit, BoundCheckException } from "../domain/runner/check-observations.ts";
import type { ChecksSliceProblem } from "../domain/runner/checks-run-report.ts";
import type { ForfeitureAssessment } from "../domain/settings/assessment.ts";
import { DEFAULT_CONVENTIONS } from "../domain/settings/conventions.ts";
import { everyOk } from "../domain/settings/every-ok.ts";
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

const authoriseArgumentsFor = (request: {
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

const REPORT_CLAUSES = [
  "CD-17#clock-sources",
  "CD-27#test-body-logic",
  "CD-2#cast-expressions",
] as const;

const createReport = (addresses: {
  readonly clockSources: ClauseAddress;
  readonly testBodyLogic: ClauseAddress;
  readonly castExpressions: ClauseAddress;
}) => {
  const castCheck: Check = { ...CAST_CHECK, clause: addresses.castExpressions };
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
    clauses: [
      {
        clause: addresses.clockSources,
        sight: { kind: "one-symptom", symptom: DATE_USED_DIRECTLY },
      },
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
      castCheck,
    ],
    namedBans: [{ outsideDependency: "lodash" }],
  };
  return { catalogue, castCheck };
};

const RECORD_PATHS = ["src/a.ts", "hone-records"] as const;

const DEBT_PATHS = ["src/a.ts", "hone-records", "hone-records/debt/claimed-type.json"] as const;

const PROJECTION_PATHS = ["src/a.ts", "hone-records", "hone.eslint.mjs"] as const;

const DEBT_CART_PATHS = [
  "src/a.ts",
  "hone-records",
  "hone-records/debt/claimed-type.json",
  "src/cart.ts",
] as const;

const DEBT_PROJECTION_PATHS = [
  "src/a.ts",
  "hone-records",
  "hone-records/debt/claimed-type.json",
  "hone.eslint.mjs",
] as const;

const DEBT_SHOP_PROJECTION_PATHS = [
  "src/a.ts",
  "hone-records",
  "hone-records/debt/claimed-type.json",
  "packages/shop/hone.eslint.mjs",
] as const;

const DEBT_SLICE_PATHS = [
  "src/a.ts",
  "hone-records",
  "hone-records/debt/claimed-type.json",
  "packages/a/hone.eslint.mjs",
] as const;

const LOCATION_PROJECTION_PATHS = [
  "src/a.ts",
  "hone-records",
  "hone-records/authorised-locations/claimed-type.json",
  "hone.eslint.mjs",
] as const;

const UNMATCHED_EXCLUDE_PATHS = ["src/a.ts", "hone-records", "dist"] as const;

const PACKAGE_PATHS = ["src/a.ts", "hone-records", "package.json"] as const;

const NATIVE_PATHS = [
  "src/a.ts",
  "hone-records",
  "eslint-suppressions.json",
  "package.json",
] as const;

const createSettingsReading = (request: {
  readonly forfeiture: ForfeitureAssessment;
  readonly edition: Edition;
  readonly reportParts: { readonly catalogue: SymptomCatalogue; readonly castCheck: Check };
}): NamedSettingsReading => ({
  available: [],
  selection: {
    selected: [
      {
        address: { ruleSet: TOOL_RULE_SET, check: "claimed-type#cast-expressions" },
        check: request.reportParts.castCheck,
        exceptions: "allowed",
        binding: {
          address: "claimed-type#cast-expressions",
          ruleSet: TOOL_RULE_SET,
          engine: ESLINT,
          checkOptions: { kind: "none" },
          pieceRoot: "/install/cast",
          settings: {},
          checkSettings: {},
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
  readonly file: RepoPath;
  readonly debtFile: RepoPath;
}): PlacedRecord => ({
  place: { file: request.debtFile, index: 0 },
  record: {
    kind: "debt",
    symptom: CLAIMED_TYPE,
    reach: WHOLE_SYMPTOM,
    file: request.file,
    holding: { held: "stated" },
  },
});

const createCast = (request: { readonly file: RepoPath }): BoundCheckHit => ({
  ruleSet: "hone",
  check: "claimed-type#cast-expressions",
  file: request.file,
  anchor: { line: 4, column: 9 },
  snippet: "body as Event",
});

const createEngineRun = (request: {
  readonly file: RepoPath;
  readonly hits: readonly BoundCheckHit[];
}): NamedEngineRun => ({
  mechanism: ESLINT,
  hits: request.hits,
  nativeExceptions: [],
  coverableKinds: [],
  projection: "current",
  coverage: {
    kind: "scoped",
    candidateFiles: [request.file],
    inapplicable: [],
  },
  comparedOutputs: [],
  slices: [],
  measured: request.hits,
  nestedConfigurations: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
});

const createInlineDisable = (request: { readonly file: RepoPath }): BoundCheckException => ({
  ruleSet: "hone",
  kind: "inline-disable",
  check: "claimed-type#cast-expressions",
  file: request.file,
  line: 3,
  text: "// eslint-disable-next-line hone/claimed-type#cast-expressions",
  reach: "one-check",
  extent: "lines",
});

const createIgnore = (request: { readonly file: RepoPath }): BoundCheckException => ({
  ruleSet: "hone",
  kind: "ignore",
  check: "claimed-type#cast-expressions",
  file: request.file,
});

const createInlineRuleConfig = (request: { readonly file: RepoPath }): BoundCheckException => ({
  ruleSet: "hone",
  kind: "inline-rule-config",
  check: "claimed-type#cast-expressions",
  file: request.file,
  line: 4,
  text: '/* eslint hone/claimed-type#cast-expressions: "off" */',
});

const createSuppressionEntry = (request: {
  readonly file: RepoPath;
  readonly suppressionsFile: RepoPath;
}): BoundCheckException => ({
  ruleSet: "hone",
  kind: "suppression-entry",
  check: "claimed-type#cast-expressions",
  file: request.file,
  location: request.suppressionsFile,
});

const createConfigOverride = (request: { readonly file: RepoPath }): BoundCheckException => ({
  ruleSet: "hone",
  kind: "config-override",
  check: "claimed-type#cast-expressions",
  file: request.file,
});

const createCommandLineOption = (request: {
  readonly packageFile: RepoPath;
}): Extract<BoundCheckException, { readonly kind: "command-line-option" }> => ({
  ruleSet: "hone",
  kind: "command-line-option",
  check: "claimed-type#cast-expressions",
  location: request.packageFile,
  script: "lint",
  option: "--no-inline-config",
  cause: { kind: "weakens-run" },
});

const runHoldingNatives = (request: {
  readonly file: RepoPath;
  readonly nativeExceptions: readonly BoundCheckException[];
}): NamedEngineRun => ({
  ...createEngineRun({ file: request.file, hits: [] }),
  nativeExceptions: request.nativeExceptions,
  coverableKinds: ["config-override", "inline-disable"],
});

const createNativeHoldingStages = (request: {
  readonly file: RepoPath;
  readonly nativeExceptions: readonly BoundCheckException[];
  readonly edition: Edition;
  readonly reportParts: { readonly catalogue: SymptomCatalogue; readonly castCheck: Check };
}): RepositoryStages =>
  createStubStages({
    edition: request.edition,
    reportParts: request.reportParts,
    file: request.file,
    engines: vi
      .fn<VersionTwoStages["engines"]>()
      .mockResolvedValue({ outcome: "ok", value: [runHoldingNatives(request)] }),
  });

const createSettingsStage = (request: {
  readonly forfeiture: ForfeitureAssessment;
  readonly edition: Edition;
  readonly reportParts: { readonly catalogue: SymptomCatalogue; readonly castCheck: Check };
}) =>
  vi
    .fn<VersionTwoStages["settings"]>()
    .mockReturnValue({ outcome: "ok", value: createSettingsReading(request) });

const createTouchedStage = (request: { readonly touched: TouchedSet }) =>
  vi.fn<VersionTwoStages["touched"]>().mockReturnValue(request.touched);

const createTouchedFile = (request: { readonly file: RepoPath }): TouchedSet => ({
  measured: "yes",
  paths: new Set([request.file]),
});

const LEFT_TO_ANOTHER_RUN: TouchedSet = { measured: "elsewhere" };

const BASE_READS: BaseReads = {
  records: vi.fn<BaseReads["records"]>(),
  renamed: vi.fn<BaseReads["renamed"]>(),
  changes: vi.fn<BaseReads["changes"]>(),
  comparability: vi.fn<BaseReads["comparability"]>(),
  changedFiles: vi.fn<BaseReads["changedFiles"]>(),
  landing: vi.fn<BaseReads["landing"]>().mockResolvedValue([]),
};

const NOTHING_TRACKED: ReturnType<VersionTwoStages["tree"]> = {
  outcome: "ok",
  value: {
    tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
    nestedRepositories: [],
    unmatchedExcludes: [],
  },
};

const createUnincludedRun = (request: {
  readonly file: RepoPath;
  readonly projectionFile: RepoPath;
}): NamedEngineRun => ({
  ...createEngineRun({ file: request.file, hits: [] }),
  projection: "not-included",
  recovery: { kind: "include-projection" },
  projectionFile: request.projectionFile,
});

const createStubStages = ({
  edition,
  reportParts,
  file,
  ...request
}: Partial<RepositoryStages> & {
  readonly file: RepoPath;
  readonly edition: Edition;
  readonly reportParts: { readonly catalogue: SymptomCatalogue; readonly castCheck: Check };
}): RepositoryStages => ({
  catalogue: vi
    .fn<VersionTwoStages["catalogue"]>()
    .mockReturnValue({ outcome: "ok", value: reportParts.catalogue }),
  settings: createSettingsStage({ forfeiture: "this-run", edition, reportParts }),
  reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue(BASE_READS),
  records: vi
    .fn<VersionTwoStages["records"]>()
    .mockReturnValue({ outcome: "ok", value: NO_RECORDS }),
  tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
    outcome: "ok",
    value: {
      tree: { tracked: [file], unchecked: [], declaredConfigRoots: [] },
      nestedRepositories: [],
      unmatchedExcludes: [],
    },
  }),
  engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
    outcome: "ok",
    value: [createEngineRun({ file, hits: [createCast({ file })] })],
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
  const readCommit = vi.fn<GitCommitPort["readCommit"]>().mockReturnValue({
    outcome: "failed",
    error: { kind: "git-failed", command: "git rev-parse", detail: "fatal: bad revision" },
  });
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

describe("versionTwoRecordDebtCommandOf", () => {
  it("builds the stages over the repository, the install and the base revision given, and measures the change whether or not debt is held", async () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;
    const stages = createStubStages({ file: fileA, reportParts, edition: firstEdition.value });

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages,
      held: nothingHeld(),
    });

    expect(ran.stagesOver).toHaveBeenCalledWith(
      expect.objectContaining({
        locations: { repoRoot: "/repo", installRoot: "/install", moduleExtension: ".ts" },
      }),
    );
    expect(ran.readCommit.mock.calls).toEqual([[{ repoRoot: "/repo", revision: "origin/main" }]]);
    expect(stages.touched).toHaveBeenCalledWith(
      expect.objectContaining({ scope: { forfeiture: "this-run", measuring: "always" } }),
    );
  });

  it("heads what it prints with the branch point of the target it is given", async () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const givenCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(givenCommit.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;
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
      recordsSourceOf: (request) => createRecordsFolder({ ...request, recordsFolder }),
      settingsSourcesOf: createSettingsSources,
      stagesOver: vi
        .fn<StagesOver>()
        .mockReturnValue(
          createStubStages({ file: fileA, reportParts, edition: firstEdition.value }),
        ),
      recordsReader: createRecordsReader({ recordsFolder }),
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages: createStubStages({ file: fileA, reportParts, edition: firstEdition.value }),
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

  it("writes the projection after recording debt, printing each projection file it wrote after the debt", async () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: PROJECTION_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder, projectionFile] = paths.value;
    const projections = vi.fn<VersionTwoStages["projections"]>().mockResolvedValue({
      outcome: "ok",
      value: [{ kind: "write", file: projectionFile, text: "export default [];\n" }],
    });

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages: createStubStages({
        file: fileA,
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;
    const projections = vi.fn<VersionTwoStages["projections"]>();
    const stages = createStubStages({
      file: fileA,
      reportParts,
      edition: firstEdition.value,
      projections,
      engines: vi
        .fn<VersionTwoStages["engines"]>()
        .mockResolvedValue({ outcome: "ok", value: [createEngineRun({ file: fileA, hits: [] })] }),
    });

    const ran = await runCommandHandler({
      recordsFolder,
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;
    const projections = vi
      .fn<VersionTwoStages["projections"]>()
      .mockResolvedValue({ outcome: "failed", error: CONFIG_ABSENT });

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages: createStubStages({
        file: fileA,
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: DEBT_CART_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder, debtFile, cart] = paths.value;

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages: createStubStages({
        file: fileA,
        reportParts,
        edition: firstEdition.value,
        records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({
          outcome: "ok",
          value: {
            ...NO_RECORDS,
            records: [createHeldDebt({ file: fileA, debtFile })],
            base: { measured: "yes", placements: [createHeldDebt({ file: fileA, debtFile })] },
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
              ...createEngineRun({ file: fileA, hits: [createCast({ file: cart })] }),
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;
    const touched = createTouchedStage({ touched: createTouchedFile({ file: fileA }) });
    const stages = createStubStages({
      file: fileA,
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
      recordsFolder,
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;
    const touched = createTouchedStage({ touched: LEFT_TO_ANOTHER_RUN });
    const stages = createStubStages({
      file: fileA,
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
      recordsFolder,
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoRecordDebtCommandOf,
      arguments: [...RECORD_ARGUMENTS, "--leave", "src/a.ts"],
      stages: createStubStages({ file: fileA, reportParts, edition: firstEdition.value }),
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

  it("writes nothing the second time, printing the held debt as already recorded", async () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages: createStubStages({ file: fileA, reportParts, edition: firstEdition.value }),
      held: debtHeld({ text: DEBT_DOCUMENT }),
    });

    expect(ran.writes).toEqual([
      [
        {
          text: "claimed-type#cast-expressions already-recorded src/a.ts: hone-records/debt/claimed-type.json already holds debt on this symptom and file; the check says why it does not answer\n",
        },
      ],
    ]);
    expect(ran.written).toEqual([]);
  });

  it("writes the debt an inline disable needs on its check and file, counting the disable as its one finding, printing it recorded", async () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages: createNativeHoldingStages({
        file: fileA,
        reportParts,
        edition: firstEdition.value,
        nativeExceptions: [createInlineDisable({ file: fileA })],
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;
    const stages = createStubStages({
      file: fileA,
      reportParts,
      edition: firstEdition.value,
      engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
        outcome: "ok",
        value: [
          {
            ...createEngineRun({ file: fileA, hits: [createCast({ file: fileA })] }),
            nativeExceptions: [createInlineDisable({ file: fileA })],
            coverableKinds: ["config-override", "inline-disable"],
          },
        ],
      }),
    });

    const ran = await runCommandHandler({
      recordsFolder,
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: NATIVE_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder, suppressionsFile, packageFile] = paths.value;
    const stages = createNativeHoldingStages({
      file: fileA,
      reportParts,
      edition: firstEdition.value,
      nativeExceptions: [
        createIgnore({ file: fileA }),
        createInlineRuleConfig({ file: fileA }),
        createSuppressionEntry({ file: fileA, suppressionsFile }),
        createCommandLineOption({ packageFile }),
      ],
    });

    const ran = await runCommandHandler({
      recordsFolder,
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;
    const stages = createNativeHoldingStages({
      file: fileA,
      reportParts,
      edition: firstEdition.value,
      nativeExceptions: [createConfigOverride({ file: fileA })],
    });

    const ran = await runCommandHandler({
      recordsFolder,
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: PACKAGE_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder, packageFile] = paths.value;
    const wrapped: BoundCheckException = {
      ...createCommandLineOption({ packageFile }),
      cause: { kind: "wrapped", command: "eslint", wrapper: "env" },
    };

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages: createNativeHoldingStages({
        file: fileA,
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;
    const stages = createNativeHoldingStages({
      file: fileA,
      reportParts,
      edition: firstEdition.value,
      nativeExceptions: [createInlineDisable({ file: fileA })],
    });

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages: {
        ...stages,
        touched: createTouchedStage({ touched: createTouchedFile({ file: fileA }) }),
      },
      held: nothingHeld(),
    });

    expect(ran.writes).toEqual([[{ text: "claimed-type#cast-expressions recorded src/a.ts\n" }]]);
  });

  it("prints the load failure line and exits 2 when a stage fails", async () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;
    const stages = createStubStages({
      file: fileA,
      reportParts,
      edition: firstEdition.value,
      settings: vi
        .fn<VersionTwoStages["settings"]>()
        .mockReturnValue({ outcome: "failed", error: CONFIG_ABSENT }),
    });

    const ran = await runCommandHandler({
      recordsFolder,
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: PROJECTION_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder, projectionFile] = paths.value;

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoRecordDebtCommandOf,
      arguments: RECORD_ARGUMENTS,
      stages: createStubStages({
        file: fileA,
        reportParts,
        edition: firstEdition.value,
        engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
          outcome: "ok",
          value: [
            {
              ...createEngineRun({ file: fileA, hits: [createCast({ file: fileA })] }),
              projection: "out-of-date",
              projectionFile,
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder, debtFile] = paths.value;
    const counted: PlacedRecord = {
      place: { file: debtFile, index: 0 },
      record: {
        kind: "debt",
        symptom: CLAIMED_TYPE,
        reach: WHOLE_SYMPTOM,
        file: fileA,
        holding: { held: "stated" },
        findings: 3,
      },
    };
    const stages = createStubStages({
      file: fileA,
      reportParts,
      edition: firstEdition.value,
      records: vi
        .fn<VersionTwoStages["records"]>()
        .mockReturnValue({ outcome: "ok", value: { ...NO_RECORDS, records: [counted] } }),
      engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
        outcome: "ok",
        value: [createEngineRun({ file: fileA, hits: [createCast({ file: fileA })] })],
      }),
    });

    const ran = await runCommandHandler({
      recordsFolder,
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

  it("names a check whose total across the changed files grew past landing under no-new-findings, and the count it leaves on the touched file", async () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder, debtFile] = paths.value;
    const landing = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(landing.outcome === "ok");
    const counted = createCountedDebt({ castCheck: reportParts.castCheck, file: fileA, debtFile });
    const cast = createCast({ file: fileA });
    const hits = [cast, { ...cast, anchor: { line: 9, column: 2 } }];
    const stages = createStubStages({
      file: fileA,
      reportParts,
      edition: firstEdition.value,
      settings: createSettingsStage({
        reportParts,
        forfeiture: "no-new-findings",
        edition: firstEdition.value,
      }),
      records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({
        outcome: "ok",
        value: {
          ...NO_RECORDS,
          records: [counted],
          base: { measured: "yes", placements: [counted] },
        },
      }),
      engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
        outcome: "ok",
        value: [createEngineRun({ file: fileA, hits })],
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

    expect(ran.writes).toEqual([
      [
        {
          text: "claimed-type#cast-expressions left src/a.ts: counts 1, this run answers 2 with it; this change touches the file, so its findings are held to the landing count\nclaimed-type#cast-expressions in src/a.ts: landing 1, observed 2; remove 1; under no-new-findings no debt is recorded past the landing total\n",
        },
      ],
    ]);
  });

  it("writes nothing and exits 0 when a check's total across the changed files grew past landing under no-new-findings", async () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder, debtFile] = paths.value;
    const landing = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(landing.outcome === "ok");
    const counted = createCountedDebt({ castCheck: reportParts.castCheck, file: fileA, debtFile });
    const cast = createCast({ file: fileA });
    const hits = [cast, { ...cast, anchor: { line: 9, column: 2 } }];
    const stages = createStubStages({
      file: fileA,
      reportParts,
      edition: firstEdition.value,
      settings: createSettingsStage({
        reportParts,
        forfeiture: "no-new-findings",
        edition: firstEdition.value,
      }),
      records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({
        outcome: "ok",
        value: {
          ...NO_RECORDS,
          records: [counted],
          base: { measured: "yes", placements: [counted] },
        },
      }),
      engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
        outcome: "ok",
        value: [createEngineRun({ file: fileA, hits })],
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

    expect({ exits: ran.exits, written: ran.written }).toEqual({
      exits: [[{ code: 0 }]],
      written: [],
    });
  });

  it("records with no base option and no target key, asking git for no commit", async () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoRecordDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages: createStubStages({ file: fileA, reportParts, edition: firstEdition.value }),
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoRecordDebtCommandOf,
      arguments: ["--repo"],
      stages: createStubStages({ file: fileA, reportParts, edition: firstEdition.value }),
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits }).toEqual({
      writes: [[{ text: ARGUMENTS_INVALID_LINE }]],
      exits: [[{ code: 2 }]],
    });
    expect(ran.stagesOver).not.toHaveBeenCalled();
  });
});

const createCountedDebt = (request: {
  readonly castCheck: Check;
  readonly file: RepoPath;
  readonly debtFile: RepoPath;
}): PlacedRecord => ({
  place: { file: request.debtFile, index: 0 },
  record: {
    kind: "debt",
    symptom: CLAIMED_TYPE,
    reach: { reaches: "one-check", check: request.castCheck },
    file: request.file,
    holding: { held: "stated" },
    findings: 1,
  },
});

const createStaleLocation = (request: {
  readonly castCheck: Check;
  readonly file: RepoPath;
  readonly locationFile: RepoPath;
}): PlacedRecord => ({
  place: { file: request.locationFile, index: 0 },
  record: {
    kind: "authorised-location",
    symptom: CLAIMED_TYPE,
    reach: { reaches: "one-check", check: request.castCheck },
    file: request.file,
    holding: {
      held: "carried",
      entry: {},
      lacks: [],
      standing: { judgement: "established" },
      binding: {},
    },
  },
});

describe("versionTwoPruneDebtCommandOf", () => {
  const createHeldDebtStages = (request: {
    readonly file: RepoPath;
    readonly debtFile: RepoPath;
    readonly edition: Edition;
    readonly reportParts: { readonly catalogue: SymptomCatalogue; readonly castCheck: Check };
  }) =>
    createStubStages({
      edition: request.edition,
      reportParts: request.reportParts,
      file: request.file,
      records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({
        outcome: "ok",
        value: { ...NO_RECORDS, records: [createHeldDebt(request)] },
      }),
      engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
        outcome: "ok",
        value: [
          {
            ...createEngineRun({ file: request.file, hits: [] }),
            coverage: { kind: "scoped", candidateFiles: [request.file], inapplicable: [] },
            measured: [
              {
                check: "claimed-type#cast-expressions",
                file: request.file,
                ruleSet: TOOL_RULE_SET,
              },
            ],
          },
        ],
      }),
    });

  it("removes the debt the run shows stale, printing each debt removed, and deletes the emptied records file", async () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder, debtFile] = paths.value;

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages: createHeldDebtStages({
        file: fileA,
        debtFile,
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: DEBT_SHOP_PROJECTION_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder, debtFile, shopProjectionFile] = paths.value;
    const stages = {
      ...createHeldDebtStages({ file: fileA, debtFile, edition: firstEdition.value, reportParts }),
      projections: vi.fn<VersionTwoStages["projections"]>().mockResolvedValue({
        outcome: "ok",
        value: [{ kind: "remove", file: shopProjectionFile }],
      }),
    };

    const ran = await runCommandHandler({
      recordsFolder,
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;
    const projections = vi
      .fn<VersionTwoStages["projections"]>()
      .mockResolvedValue({ outcome: "ok", value: [] });

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages: createStubStages({
        file: fileA,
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder, debtFile] = paths.value;
    const counted: PlacedRecord = {
      place: { file: debtFile, index: 0 },
      record: {
        kind: "debt",
        symptom: CLAIMED_TYPE,
        reach: WHOLE_SYMPTOM,
        file: fileA,
        holding: { held: "stated" },
        findings: 3,
      },
    };
    const stages = createStubStages({
      file: fileA,
      reportParts,
      edition: firstEdition.value,
      records: vi
        .fn<VersionTwoStages["records"]>()
        .mockReturnValue({ outcome: "ok", value: { ...NO_RECORDS, records: [counted] } }),
      engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
        outcome: "ok",
        value: [createEngineRun({ file: fileA, hits: [createCast({ file: fileA })] })],
      }),
    });

    const ran = await runCommandHandler({
      recordsFolder,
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder, debtFile] = paths.value;
    const counted: PlacedRecord = {
      place: { file: debtFile, index: 0 },
      record: {
        kind: "debt",
        symptom: CLAIMED_TYPE,
        reach: WHOLE_SYMPTOM,
        file: fileA,
        holding: { held: "stated" },
        findings: 0,
      },
    };
    const stages = createStubStages({
      file: fileA,
      reportParts,
      edition: firstEdition.value,
      records: vi
        .fn<VersionTwoStages["records"]>()
        .mockReturnValue({ outcome: "ok", value: { ...NO_RECORDS, records: [counted] } }),
      engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
        outcome: "ok",
        value: [
          {
            ...runHoldingNatives({
              file: fileA,
              nativeExceptions: [createInlineDisable({ file: fileA })],
            }),
            measured: [
              { check: "claimed-type#cast-expressions", file: fileA, ruleSet: TOOL_RULE_SET },
            ],
          },
        ],
      }),
    });

    const ran = await runCommandHandler({
      recordsFolder,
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
    readonly file: RepoPath;
    readonly recordsFolder: RepoPath;
    readonly debtFile: RepoPath;
    readonly run: NamedEngineRun;
    readonly edition: Edition;
    readonly reportParts: { readonly catalogue: SymptomCatalogue; readonly castCheck: Check };
  }) => {
    const ran = await runCommandHandler({
      recordsFolder: request.recordsFolder,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages: createStubStages({
        reportParts: request.reportParts,
        edition: request.edition,
        file: request.file,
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: DEBT_PROJECTION_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder, debtFile, projectionFile] = paths.value;

    const pruned = await runPruneWhileEngineRan({
      file: fileA,
      recordsFolder,
      debtFile,
      reportParts,
      edition: firstEdition.value,
      run: {
        ...createEngineRun({ file: fileA, hits: [] }),
        projection: "not-included",
        recovery: { kind: "include-projection" },
        projectionFile,
      },
    });

    expect(pruned).toEqual({
      writes: [[{ text: "" }]],
      exits: [[{ code: 0 }]],
      removed: [],
    });
  });

  it("refuses, keeping the debt, when a package slice is missing, naming the project command that writes it", async () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: DEBT_SLICE_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder, debtFile, sliceFile] = paths.value;
    const missingSlice: ChecksSliceProblem = {
      file: sliceFile,
      state: "missing",
    };

    const pruned = await runPruneWhileEngineRan({
      file: fileA,
      recordsFolder,
      debtFile,
      reportParts,
      edition: firstEdition.value,
      run: { ...createEngineRun({ file: fileA, hits: [] }), slices: [missingSlice] },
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: DEBT_PROJECTION_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder, debtFile, projectionFile] = paths.value;

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages: createStubStages({
        file: fileA,
        reportParts,
        edition: firstEdition.value,
        records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({
          outcome: "ok",
          value: { ...NO_RECORDS, records: [createHeldDebt({ file: fileA, debtFile })] },
        }),
        tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue(NOTHING_TRACKED),
        engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
          outcome: "ok",
          value: [createUnincludedRun({ file: fileA, projectionFile })],
        }),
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: LOCATION_PROJECTION_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder, locationFile, projectionFile] = paths.value;

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages: createStubStages({
        file: fileA,
        reportParts,
        edition: firstEdition.value,
        records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({
          outcome: "ok",
          value: {
            ...NO_RECORDS,
            records: [
              createStaleLocation({ castCheck: reportParts.castCheck, file: fileA, locationFile }),
            ],
          },
        }),
        tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue(NOTHING_TRACKED),
        engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
          outcome: "ok",
          value: [createUnincludedRun({ file: fileA, projectionFile })],
        }),
        renamed: vi
          .fn<VersionTwoStages["renamed"]>()
          .mockReturnValue({ measured: "yes", renamed: new Map() }),
        touched: vi
          .fn<VersionTwoStages["touched"]>()
          .mockReturnValue({ measured: "no", base: { state: "not-given" } }),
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: DEBT_PROJECTION_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder, debtFile, projectionFile] = paths.value;
    const settings = createSettingsReading({
      reportParts,
      edition: firstEdition.value,
      forfeiture: "this-run",
    });

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages: createStubStages({
        file: fileA,
        reportParts,
        edition: firstEdition.value,
        settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
          outcome: "ok",
          value: { ...settings, selection: { ...settings.selection, excluded: [fileA] } },
        }),
        records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({
          outcome: "ok",
          value: { ...NO_RECORDS, records: [createHeldDebt({ file: fileA, debtFile })] },
        }),
        tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue(NOTHING_TRACKED),
        engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
          outcome: "ok",
          value: [createUnincludedRun({ file: fileA, projectionFile })],
        }),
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder, debtFile] = paths.value;
    const measured: NamedEngineRun = {
      ...createEngineRun({ file: fileA, hits: [] }),
      measured: [{ check: "claimed-type#cast-expressions", file: fileA, ruleSet: TOOL_RULE_SET }],
    };

    const pruned = await runPruneWhileEngineRan({
      file: fileA,
      recordsFolder,
      debtFile,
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;
    const stages = createStubStages({ file: fileA, reportParts, edition: firstEdition.value });

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo"],
      stages,
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits }).toEqual({
      writes: [[{ text: "" }]],
      exits: [[{ code: 0 }]],
    });
    expect(stages.touched).toHaveBeenCalledWith(
      expect.objectContaining({ scope: { forfeiture: "this-run", measuring: "when-debt-held" } }),
    );
  });

  it("heads what it prints with the branch point of the target it is given", async () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;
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
      recordsSourceOf: (request) => createRecordsFolder({ ...request, recordsFolder }),
      settingsSourcesOf: createSettingsSources,
      stagesOver: vi
        .fn<StagesOver>()
        .mockReturnValue(
          createStubStages({ file: fileA, reportParts, edition: firstEdition.value }),
        ),
      recordsReader: createRecordsReader({ recordsFolder }),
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: UNMATCHED_EXCLUDE_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder, unmatchedExclude] = paths.value;
    const stages = createStubStages({
      file: fileA,
      reportParts,
      edition: firstEdition.value,
      tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
        outcome: "ok",
        value: {
          tree: { tracked: [fileA], unchecked: [], declaredConfigRoots: [] },
          nestedRepositories: [],
          unmatchedExcludes: [unmatchedExclude],
        },
      }),
    });

    const ran = await runCommandHandler({
      recordsFolder,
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

  it("measures from the landing commit it is given under no-new-findings", async () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;
    const stages = createStubStages({ file: fileA, reportParts, edition: firstEdition.value });
    const landing = "1234567890abcdef1234567890abcdef12345678";

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo", "/repo", "--forfeiture", "no-new-findings", "--base-revision", landing],
      stages,
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits }).toEqual({
      writes: [[{ text: "" }]],
      exits: [[{ code: 0 }]],
    });
    expect(stages.touched).toHaveBeenCalledWith(
      expect.objectContaining({
        scope: { forfeiture: "no-new-findings" },
      }),
    );
  });

  it("refuses no-new-findings given a branch name as its base, measuring nothing", async () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;
    const stages = createStubStages({ file: fileA, reportParts, edition: firstEdition.value });

    const ran = await runCommandHandler({
      recordsFolder,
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;
    const stages = createStubStages({
      file: fileA,
      reportParts,
      edition: firstEdition.value,
      records: vi
        .fn<VersionTwoStages["records"]>()
        .mockReturnValue({ outcome: "failed", error: CONFIG_ABSENT }),
    });

    const ran = await runCommandHandler({
      recordsFolder,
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoPruneDebtCommandOf,
      arguments: ["--repo"],
      stages: createStubStages({ file: fileA, reportParts, edition: firstEdition.value }),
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

const ACCEPTED_ARGUMENTS = authoriseArgumentsFor({
  repo: "/repo",
  answers: "claimed-type#cast-expressions",
  rootCause: ACCEPTED_ROOT_CAUSE,
  rootEvidence: ROOT_EVIDENCE,
  owner: OWNER,
});

const REFUSED_ARGUMENTS = authoriseArgumentsFor({
  repo: "/repo",
  answers: "claimed-type#cast-expressions",
  rootCause: "no",
  rootEvidence: ROOT_EVIDENCE,
  owner: OWNER,
});

const REPOINTED_ARGUMENTS = [
  ...authoriseArgumentsFor({
    repo: "/repo",
    answers: "claimed-type#cast-expressions",
    rootCause: ACCEPTED_ROOT_CAUSE,
    rootEvidence:
      "`git grep -n slugPattern tools/` today still returns tools/audit/name-matcher.ts:16 and no import from packages/values.",
    owner: OWNER,
  }),
  "--repoint",
];

const REASONED_AGAIN_ARGUMENTS = [
  ...authoriseArgumentsFor({
    repo: "/repo",
    answers: "claimed-type#cast-expressions",
    rootCause: ACCEPTED_ROOT_CAUSE,
    rootEvidence: ROOT_EVIDENCE,
    owner: "capture 02b0c532",
  }),
  "--repoint",
];

describe("versionTwoAuthoriseCommandOf", () => {
  it("reads the catalogue and the settings, never running the engines", async () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;
    const stages = createStubStages({ file: fileA, reportParts, edition: firstEdition.value });

    await runCommandHandler({
      recordsFolder,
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const teamRuleSet = { name: acme.value };
    const teamCast: Symptom = { ...CLAIMED_TYPE, ruleSet: teamRuleSet, name: "team-cast" };

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoAuthoriseCommandOf,
      arguments: authoriseArgumentsFor({
        repo: "/repo",
        answers: "acme/team-cast#casts",
        rootCause: ACCEPTED_ROOT_CAUSE,
        rootEvidence: ROOT_EVIDENCE,
        owner: OWNER,
      }),
      stages: createStubStages({
        file: fileA,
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
            externalCatalogues: [
              {
                ruleSet: teamRuleSet,
                catalogue: { ...reportParts.catalogue, symptoms: [teamCast], checks: [] },
              },
            ],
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoAuthoriseCommandOf,
      arguments: ACCEPTED_ARGUMENTS,
      stages: createStubStages({ file: fileA, reportParts, edition: firstEdition.value }),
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

  it("prints the location already authorised, writing nothing, when the records hold it", async () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;

    const first = await runCommandHandler({
      recordsFolder,
      handler: versionTwoAuthoriseCommandOf,
      arguments: ACCEPTED_ARGUMENTS,
      stages: createStubStages({ file: fileA, reportParts, edition: firstEdition.value }),
      held: nothingHeld(),
    });
    const firstWrite = first.written[0];
    assert.isDefined(firstWrite);

    const second = await runCommandHandler({
      recordsFolder,
      handler: versionTwoAuthoriseCommandOf,
      arguments: ACCEPTED_ARGUMENTS,
      stages: createStubStages({ file: fileA, reportParts, edition: firstEdition.value }),
      held: authorisedLocationHeld({ text: firstWrite[0].text }),
    });

    expect(second.writes).toEqual([
      [
        {
          text: "claimed-type#cast-expressions already-authorised src/a.ts: hone-records/authorised-locations/claimed-type.json already holds this record\n",
        },
      ],
    ]);
    expect(second.written).toEqual([]);
  });

  it("with --repoint replaces the held location's evidence and prints it repointed", async () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;

    const first = await runCommandHandler({
      recordsFolder,
      handler: versionTwoAuthoriseCommandOf,
      arguments: ACCEPTED_ARGUMENTS,
      stages: createStubStages({ file: fileA, reportParts, edition: firstEdition.value }),
      held: nothingHeld(),
    });
    const firstWrite = first.written[0];
    assert.isDefined(firstWrite);

    const repointed = await runCommandHandler({
      recordsFolder,
      handler: versionTwoAuthoriseCommandOf,
      arguments: REPOINTED_ARGUMENTS,
      stages: createStubStages({ file: fileA, reportParts, edition: firstEdition.value }),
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;

    const first = await runCommandHandler({
      recordsFolder,
      handler: versionTwoAuthoriseCommandOf,
      arguments: ACCEPTED_ARGUMENTS,
      stages: createStubStages({ file: fileA, reportParts, edition: firstEdition.value }),
      held: nothingHeld(),
    });
    const firstWrite = first.written[0];
    assert.isDefined(firstWrite);

    const refused = await runCommandHandler({
      recordsFolder,
      handler: versionTwoAuthoriseCommandOf,
      arguments: REASONED_AGAIN_ARGUMENTS,
      stages: createStubStages({ file: fileA, reportParts, edition: firstEdition.value }),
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoAuthoriseCommandOf,
      arguments: REPOINTED_ARGUMENTS,
      stages: createStubStages({ file: fileA, reportParts, edition: firstEdition.value }),
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits, written: ran.written }).toEqual({
      writes: [[{ text: "claimed-type#cast-expressions not-held src/a.ts\n" }]],
      exits: [[{ code: 0 }]],
      written: [],
    });
  });

  it("prints each refusal and exits 0, writing nothing, when the form refuses the chain", async () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoAuthoriseCommandOf,
      arguments: REFUSED_ARGUMENTS,
      stages: createStubStages({ file: fileA, reportParts, edition: firstEdition.value }),
      held: nothingHeld(),
    });

    expect(ran.exits).toEqual([[{ code: 0 }]]);
    expect(ran.writes).toEqual([
      [{ text: expect.stringMatching(/^claimed-type#cast-expressions refused src\/a\.ts: /) }],
    ]);
    expect(ran.written).toEqual([]);
  });

  it("prints the load failure line and exits 2 when the catalogue cannot be read", async () => {
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;
    const stages = createStubStages({
      file: fileA,
      reportParts,
      edition: firstEdition.value,
      catalogue: vi
        .fn<VersionTwoStages["catalogue"]>()
        .mockReturnValue({ outcome: "failed", error: CONFIG_ABSENT }),
    });

    const ran = await runCommandHandler({
      recordsFolder,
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
    const addresses = everyOk({ entries: REPORT_CLAUSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const reportParts = createReport({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: RECORD_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, recordsFolder] = paths.value;

    const ran = await runCommandHandler({
      recordsFolder,
      handler: versionTwoAuthoriseCommandOf,
      arguments: ["--repo"],
      stages: createStubStages({ file: fileA, reportParts, edition: firstEdition.value }),
      held: nothingHeld(),
    });

    expect({ writes: ran.writes, exits: ran.exits }).toEqual({
      writes: [[{ text: ARGUMENTS_INVALID_LINE }]],
      exits: [[{ code: 2 }]],
    });
    expect(ran.stagesOver).not.toHaveBeenCalled();
  });
});
