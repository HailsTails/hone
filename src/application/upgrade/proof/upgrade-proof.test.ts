import { assert, describe, expect, it, vi } from "vitest";

import type { CheckFinding } from "../../../domain/finding/governance.ts";
import type {
  Check,
  Engine,
  Principle,
  Symptom,
  SymptomAddress,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import { createFindingCounts } from "../../../domain/records/answering/finding-counts.ts";
import type { PrunableDebt } from "../../../domain/records/debt/prunable-debt.ts";
import type { HeadRecord } from "../../../domain/records/upgrade/head-records.ts";
import {
  createVersionOneContent,
  type ToolUpgradeCatalogue,
} from "../../../domain/records/upgrade/version-one-clauses.ts";
import type { LoadFailure } from "../../../domain/report/load-failure.ts";
import type { RunReport } from "../../../domain/report/run-report.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot, isAbsolutePath } from "../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET, createMemberClauseIndex } from "../../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { isEveryValue } from "../../../domain/settings/every-value.ts";
import type { ConsumerSelectionFile } from "../../../domain/settings/selection/selection-file.ts";
import type { EntryKindPort } from "../../ports/file-system/entry-kind-port.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { PathPort, RelativeLocation } from "../../ports/host/path-port.ts";
import type { SettingsFileFormat } from "../../ports/settings/settings-file-format.ts";
import type {
  EffectsApplied,
  ProofEffects,
  RemovalEffects,
  RemovalsApplied,
} from "../../ports/upgrade/proof-effect.ts";
import type { ProofRefusal } from "../../ports/upgrade/proof-outcome.ts";
import type { ProofRuns } from "../../ports/upgrade/proof-runs.ts";
import type {
  RecordAnswerOracle,
  FileCarveOutRecord,
} from "../../ports/upgrade/record-answer-oracle.ts";
import type { RecordCommands } from "../../ports/upgrade/record-commands.ts";
import type { VersionOneReading } from "../../ports/upgrade/version-one-reading.ts";
import type { VersionOneImportsMapping } from "../patching/projection-patching.ts";
import type { VersionOneProjection } from "./team-config-finder.ts";
import type { ProjectionFilesOf } from "./upgrade-plan.ts";
import { upgradeProof, type UpgradeProofRequest } from "./upgrade-proof.ts";
import type {
  VersionOneProjectionsOf,
  VersionOneProjectionsReading,
} from "./version-one-projections-reading.ts";

const AUDIT = "walker" as const;

const NO_HIDDEN_EFFECTS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "no-hidden-effects",
  title: "No hidden effects",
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

const WALKER: Engine = { name: "walker" };

const ESLINT_ENGINE: Engine = { name: "eslint" };

const LOOP_KEYWORD: Symptom = {
  ruleSet: "hone",
  name: "loop-keyword",
  title: "Loop keyword",
  seen: "`for` or `while`.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const REBINDING: Symptom = {
  ruleSet: "hone",
  name: "rebinding",
  title: "Rebinding",
  seen: "`for` or `while`.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const SETTINGS_ADDRESSES = ["CD-15#loops", "CD-27#test-body-logic", "CD-13#layering"] as const;

const LOOP_KEYWORD_LOOPS = {
  name: "loops",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/loops.md",
  engines: [WALKER, ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
} satisfies Check;

const LOOP_KEYWORD_TEST_BODY = {
  name: "test-body",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/test-body.md",
  engines: [WALKER],
  forms: [{ name: "a-for-loop", fix: "Write out each case the loop would visit." }],
  findingSpecifics: [],
} satisfies Check;

const REBINDING_TEST_BODY = {
  name: "test-body",
  symptom: REBINDING,
  page: "rebinding/test-body.md",
  engines: [WALKER],
  forms: [
    {
      name: "a-let",
      fix: "A reassigned local makes the test depend on hidden state. Keep the expected values fixed and assert the interaction you need to observe.",
    },
  ],
  findingSpecifics: [],
} satisfies Check;

const LOOP_KEYWORD_ADDRESS: SymptomAddress = { ruleSet: "hone", name: "loop-keyword" };

const REBINDING_ADDRESS: SymptomAddress = { ruleSet: "hone", name: "rebinding" };

const createToolCatalogue = (addresses: {
  readonly loops: ClauseAddress;
  readonly testBody: ClauseAddress;
  readonly layering: ClauseAddress;
}): ToolUpgradeCatalogue => {
  const settingsCatalogue: SymptomCatalogue = {
    principles: [NO_HIDDEN_EFFECTS],
    rules: [],
    cases: [],
    recipes: [],
    recordKinds: [AUTHORISED_LOCATION_KIND, DEBT_KIND],
    symptoms: [LOOP_KEYWORD, REBINDING],
    reviewOnlyChecks: [],
    checks: [LOOP_KEYWORD_LOOPS, LOOP_KEYWORD_TEST_BODY, REBINDING_TEST_BODY],
    namedBans: [],
  };

  return {
    catalogue: { ...settingsCatalogue, checks: [LOOP_KEYWORD_LOOPS] },
    versionOneClauses: createMemberClauseIndex({
      members: [
        {
          clause: addresses.loops,
          sight: { kind: "one-symptom", symptom: LOOP_KEYWORD_ADDRESS },
          checks: [LOOP_KEYWORD_LOOPS],
        },
        {
          clause: addresses.testBody,
          sight: {
            kind: "symptom-by-form",
            forms: [
              { form: "a-for-loop", symptom: LOOP_KEYWORD_ADDRESS },
              { form: "a-let", symptom: REBINDING_ADDRESS },
            ],
          },
          checks: [LOOP_KEYWORD_TEST_BODY, REBINDING_TEST_BODY],
        },
        {
          clause: addresses.layering,
          sight: { kind: "one-symptom", symptom: REBINDING_ADDRESS },
          checks: [],
        },
      ],
    }),
  };
};

const VERSION_ONE_FILES = [
  "src/a.ts",
  "discipline-exceptions/cd-15.json",
  "discipline-exceptions",
  "disciplines.json",
  "disciplines.eslint.mjs",
] as const;

const VERSION_TWO_LAYOUT_FILES = ["hone.config.json", "hone-records"] as const;

const VERSION_TWO_FILES = [
  ...VERSION_TWO_LAYOUT_FILES,
  "hone.eslint.mjs",
  "eslint.config.mjs",
] as const;

const REPO = "/repo";

const createCarveOut = (request: {
  readonly loops: ClauseAddress;
  readonly file: RepoPath;
}): FileCarveOutRecord => ({
  kind: "file-carve-out",
  clause: request.loops,
  mechanism: AUDIT,
  file: request.file,
  reason: "legacy loop",
});

const ORIGINAL_CONFIG =
  'import disciplines from "./disciplines.eslint.mjs";\nexport default [...disciplines];\n';

const createReading = (request: { readonly carveOut: FileCarveOutRecord }): VersionOneReading => {
  const selection: ConsumerSelectionFile = {
    version: 1,
    ruleSets: [],
    clauses: createMemberClauseIndex({
      members: [{ clause: request.carveOut.clause, choice: { state: "run", mechanism: AUDIT } }],
    }),
    exclude: [],
    eslintConfigRoots: [],
    fileExceptionWhyChains: "required",
    reportOutput: "full",
    assessment: { forfeiture: "this-run" },
    clauseSettings: createMemberClauseIndex({ members: [] }),
    checkEditions: "pinned",
  };

  const carveOutHead: HeadRecord = {
    kind: "file-carve-out",
    record: request.carveOut,
    entry: {
      kind: "file-carve-out",
      clause: "CD-15#loops",
      file: "src/a.ts",
      reason: "legacy loop",
    },
  };

  return { selection, stated: [], layoutText: "{}", heads: [carveOutHead] };
};

const createFoundProjections = (request: {
  readonly projection: RepoPath;
  readonly teamConfig: RepoPath;
}): VersionOneProjectionsReading => {
  const rootProjection: VersionOneProjection = {
    projection: request.projection,
    teamConfigs: [{ file: request.teamConfig, text: ORIGINAL_CONFIG }],
  };

  return { written: [], removed: [], outcome: { outcome: "ok", value: [rootProjection] } };
};

const EMPTY_AFTER: RunReport = {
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

const createNamedLoopFinding = (request: { readonly file: RepoPath }): CheckFinding => ({
  ruleSet: TOOL_RULE_SET,
  file: request.file,
  anchor: { line: 3, column: 1 },
  snippet: "the loop line",
  mechanism: AUDIT,
  check: "loop-keyword#loops",
});

const IN_RECORDS_FOLDER: RelativeLocation = { relation: "within-root", path: "cd-15.json" };

const IN_REPOSITORY_ROOT: RelativeLocation = {
  relation: "within-root",
  path: "discipline-exceptions.json",
};

const OUTSIDE_RECORDS_FOLDER: RelativeLocation = {
  relation: "within-root",
  path: "../tools/x.json",
};

const pathOver = (request: {
  readonly join: PathPort["join"];
  readonly relative: PathPort["relative"];
}): PathPort => ({
  join: request.join,
  joinRepository: vi.fn<PathPort["joinRepository"]>(),
  relative: request.relative,
  directoryOf: vi
    .fn<PathPort["directoryOf"]>()
    .mockReturnValueOnce("/repo")
    .mockReturnValueOnce("/repo/hone-records/debt")
    .mockReturnValueOnce("/repo/hone-records")
    .mockReturnValueOnce("/repo")
    .mockReturnValueOnce("/repo"),
  repositoryDirectoryOf: vi.fn<PathPort["repositoryDirectoryOf"]>(),
  resolve: vi.fn<PathPort["resolve"]>(),
  fromFileUrl: vi.fn<PathPort["fromFileUrl"]>(),
});

const joiningRecordsFolderFiles = () =>
  vi
    .fn<PathPort["join"]>()
    .mockReturnValueOnce("/repo/hone.config.json")
    .mockReturnValueOnce("/repo/hone-records/debt/loop-keyword.json")
    .mockReturnValueOnce("/repo/hone.eslint.mjs")
    .mockReturnValueOnce("/repo/eslint.config.mjs")
    .mockReturnValueOnce("/repo/discipline-exceptions/cd-15.json")
    .mockReturnValueOnce("/repo/discipline-exceptions")
    .mockReturnValueOnce("/repo/disciplines.eslint.mjs")
    .mockReturnValueOnce("/repo/disciplines.json");

const recordsFolderPath = () =>
  pathOver({
    join: joiningRecordsFolderFiles(),
    relative: vi.fn<PathPort["relative"]>().mockReturnValue(IN_RECORDS_FOLDER),
  });

const teamRuleSetPath = () =>
  pathOver({
    join: vi
      .fn<PathPort["join"]>()
      .mockReturnValueOnce("/repo/hone.config.json")
      .mockReturnValueOnce("/repo/hone-records/debt/loop-keyword.json")
      .mockReturnValueOnce("/repo/hone.eslint.mjs")
      .mockReturnValueOnce("/repo/eslint.config.mjs")
      .mockReturnValueOnce("/repo/discipline-exceptions/cd-15.json")
      .mockReturnValueOnce("/repo/acme/rules/ACME-1/discipline.json")
      .mockReturnValueOnce("/repo/acme/rules/ACME-1")
      .mockReturnValueOnce("/repo/discipline-exceptions")
      .mockReturnValueOnce("/repo/disciplines.eslint.mjs")
      .mockReturnValueOnce("/repo/disciplines.json"),
    relative: vi.fn<PathPort["relative"]>().mockReturnValue(IN_RECORDS_FOLDER),
  });

const sliceFirstPath = () =>
  pathOver({
    join: vi
      .fn<PathPort["join"]>()
      .mockReturnValueOnce("/repo/old/disciplines.eslint.mjs")
      .mockReturnValueOnce("/repo/hone.config.json")
      .mockReturnValueOnce("/repo/hone-records/debt/loop-keyword.json")
      .mockReturnValueOnce("/repo/hone.eslint.mjs")
      .mockReturnValueOnce("/repo/eslint.config.mjs")
      .mockReturnValueOnce("/repo/discipline-exceptions/cd-15.json")
      .mockReturnValueOnce("/repo/discipline-exceptions")
      .mockReturnValueOnce("/repo/disciplines.eslint.mjs")
      .mockReturnValueOnce("/repo/disciplines.json"),
    relative: vi.fn<PathPort["relative"]>().mockReturnValue(IN_RECORDS_FOLDER),
  });

const repositoryRootPath = () =>
  pathOver({
    join: vi
      .fn<PathPort["join"]>()
      .mockReturnValueOnce("/repo/hone.config.json")
      .mockReturnValueOnce("/repo/hone-records/debt/loop-keyword.json")
      .mockReturnValueOnce("/repo/hone.eslint.mjs")
      .mockReturnValueOnce("/repo/eslint.config.mjs")
      .mockReturnValueOnce("/repo/discipline-exceptions.json")
      .mockReturnValueOnce("/repo/disciplines.eslint.mjs")
      .mockReturnValueOnce("/repo/disciplines.json"),
    relative: vi.fn<PathPort["relative"]>().mockReturnValue(IN_REPOSITORY_ROOT),
  });

const outsideRecordsFolderPath = () =>
  pathOver({
    join: vi
      .fn<PathPort["join"]>()
      .mockReturnValueOnce("/repo/hone.config.json")
      .mockReturnValueOnce("/repo/hone-records/debt/loop-keyword.json")
      .mockReturnValueOnce("/repo/hone.eslint.mjs")
      .mockReturnValueOnce("/repo/eslint.config.mjs")
      .mockReturnValueOnce("/repo/tools/x.json")
      .mockReturnValueOnce("/repo/discipline-exceptions")
      .mockReturnValueOnce("/repo/disciplines.eslint.mjs")
      .mockReturnValueOnce("/repo/disciplines.json"),
    relative: vi.fn<PathPort["relative"]>().mockReturnValue(OUTSIDE_RECORDS_FOLDER),
  });

const SETTINGS_FORMAT: Pick<SettingsFileFormat, "mapSettingsToDocument" | "mapDocumentToText"> = {
  mapSettingsToDocument: () => ({}),
  mapDocumentToText: () => "the settings format's text",
};

const kindsOfEveryPlannedFileNew = () =>
  vi
    .fn<EntryKindPort["kindOf"]>()
    .mockReturnValueOnce("absent")
    .mockReturnValueOnce("absent")
    .mockReturnValueOnce("absent")
    .mockReturnValueOnce("directory")
    .mockReturnValueOnce("absent")
    .mockReturnValueOnce("absent")
    .mockReturnValueOnce("directory")
    .mockReturnValueOnce("directory");

const kindsOfExistingFirstFile = () => vi.fn<EntryKindPort["kindOf"]>().mockReturnValueOnce("file");

const createRootProjectionFiles = (request: {
  readonly file: RepoPath;
}): Awaited<ReturnType<ProjectionFilesOf>> => {
  const projectionFile = { file: request.file, text: "projection text" };

  return {
    outcome: "ok",
    value: { entries: [{ ...projectionFile, kind: "write" }], projections: [projectionFile] },
  };
};

const createObsoleteProjectionFiles = (request: {
  readonly file: RepoPath;
  readonly removed: RepoPath;
}): Awaited<ReturnType<ProjectionFilesOf>> => {
  const projectionFile = { file: request.file, text: "projection text" };

  return {
    outcome: "ok",
    value: {
      projections: [projectionFile],
      entries: [
        { ...projectionFile, kind: "write" },
        { kind: "remove", file: request.removed },
      ],
    },
  };
};

const createSingleFileLayout = (request: {
  readonly record: RepoPath;
  readonly settings: RepoPath;
}): UpgradeProofRequest["versionOneFiles"] => ({
  recordsFiles: [request.record],
  recordsFolders: [],
  recordsRoot: { kind: "repository" },
  settings: request.settings,
});

const SETTINGS_PATH = "/repo/hone.config.json";

const DEBT_PATH = "/repo/hone-records/debt/loop-keyword.json";

const PROJECTION_PATH = "/repo/hone.eslint.mjs";

const CONFIG_PATH = "/repo/eslint.config.mjs";

const RECORDS_FOLDER = "/repo/hone-records";

const DEBT_FOLDER = "/repo/hone-records/debt";

const CARVE_OUT_FILE = "/repo/discipline-exceptions/cd-15.json";

const VERSION_ONE_RECORDS_FOLDER = "/repo/discipline-exceptions";

const VERSION_ONE_PROJECTION = "/repo/disciplines.eslint.mjs";

const VERSION_ONE_SETTINGS = "/repo/disciplines.json";

const CREATED_SLICE = "/repo/packages/a/disciplines.eslint.mjs";

const WRITTEN_PATHS = {
  repo: REPO,
  settingsPath: SETTINGS_PATH,
  debtPath: DEBT_PATH,
  projectionPath: PROJECTION_PATH,
  configPath: CONFIG_PATH,
  recordsFolder: RECORDS_FOLDER,
  debtFolder: DEBT_FOLDER,
} as const;

const REMOVAL_PATHS = {
  ...WRITTEN_PATHS,
  carveOutFile: CARVE_OUT_FILE,
  versionOneRecordsFolder: VERSION_ONE_RECORDS_FOLDER,
  versionOneProjection: VERSION_ONE_PROJECTION,
  versionOneSettings: VERSION_ONE_SETTINGS,
} as const;

const REWRITTEN_CONFIG =
  'import disciplines from "./hone.eslint.mjs";\nexport default [...disciplines];\n';

const WRITTEN_FILES = [
  "hone.config.json",
  "hone-records/debt/loop-keyword.json",
  "hone.eslint.mjs",
];

const CONFIG_READ = { outcome: "ok", value: ORIGINAL_CONFIG } as const;

const createAnswered = (request: {
  readonly carveOut: FileCarveOutRecord;
}): Awaited<ReturnType<RecordAnswerOracle["answer"]>> => ({
  outcome: "ok",
  value: [
    {
      kind: "file-carve-out",
      record: request.carveOut,
      answer: {
        credit: "findings",
        checks: [{ name: "loops", symptom: { ruleSet: "hone", name: "loop-keyword" } }],
      },
    },
  ],
});

const VERSION_ONE_PASSING = {
  outcome: "ok",
  value: {
    excluded: [],
    notAdopted: [],
    notRun: [],
    editions: [],
    forfeitures: [],
    findings: [],
    exempted: [],
    uncovered: [],
    stale: [],
    forfeited: [],
    unrecorded: [],
    doublyHeld: [],
    invalidRecords: [],
    unmeasured: [],
    projectionProblems: [],
    assessment: [],
  },
} as const;

const AFTER_RUN = { outcome: "ok", value: { report: EMPTY_AFTER, failing: [] } } as const;

const NOTHING_CHANGED = { write: [], remove: [] };

const createPrunedDebt = (request: {
  readonly debtFile: RepoPath;
  readonly goneFile: RepoPath;
}): PrunableDebt => {
  return {
    place: { file: request.debtFile, index: 0 },
    debt: {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "one-check", check: LOOP_KEYWORD_LOOPS },
      file: request.goneFile,
      holding: { held: "stated" },
    },
    reason: "file-gone",
  };
};

const createVersionOneRepository = (request: {
  readonly repoRoot: AbsolutePath;
  readonly carveOut: FileCarveOutRecord;
  readonly testBody: ClauseAddress;
  readonly layering: ClauseAddress;
  readonly files: {
    readonly record: RepoPath;
    readonly folder: RepoPath;
    readonly settings: RepoPath;
    readonly settingsFile: RepoPath;
    readonly recordsFolder: RepoPath;
  };
}): Pick<
  UpgradeProofRequest,
  | "reading"
  | "versionOneFiles"
  | "versionOne"
  | "repoRoot"
  | "trackedPaths"
  | "settingsFormat"
  | "settingsFile"
  | "recordsFolder"
  | "ruleSetLayout"
  | "recordCommands"
  | "mapVersionOneImports"
> => ({
  reading: createReading(request),
  versionOneFiles: {
    recordsFiles: [request.files.record],
    recordsFolders: [],
    recordsRoot: { kind: "folder", folder: request.files.folder },
    settings: request.files.settings,
  },
  versionOne: createVersionOneContent({
    tool: createToolCatalogue({ ...request, loops: request.carveOut.clause }),
    teams: [],
  }),
  repoRoot: request.repoRoot,
  trackedPaths: [],
  mapVersionOneImports: vi.fn<VersionOneImportsMapping>(),
  settingsFormat: SETTINGS_FORMAT,
  settingsFile: request.files.settingsFile,
  recordsFolder: request.files.recordsFolder,
  ruleSetLayout: { removed: [], folders: [] },
  recordCommands: {
    project: vi
      .fn<RecordCommands["project"]>()
      .mockResolvedValue({ outcome: "ok", value: NOTHING_CHANGED }),
    removeCarried: vi
      .fn<RecordCommands["removeCarried"]>()
      .mockResolvedValue({ outcome: "ok", value: { changes: NOTHING_CHANGED, done: [] } }),
    recordDebt: vi.fn<RecordCommands["recordDebt"]>().mockResolvedValue({
      outcome: "ok",
      value: {
        changes: NOTHING_CHANGED,
        done: { outcomes: [], recounted: [], unraised: [], increased: [] },
      },
    }),
    pruneDebt: vi.fn<RecordCommands["pruneDebt"]>().mockResolvedValue({
      outcome: "ok",
      value: {
        changes: NOTHING_CHANGED,
        done: {
          debts: { removed: [], recounted: [], unraised: [] },
          records: [],
          excludes: [],
          fixtures: [],
        },
      },
    }),
  },
});

const CONFIG_ABSENT = {
  kind: "run-failed",
  failure: { context: "shared", failure: { kind: "config-absent", repo: "/repo" } },
} as const;

const NOTHING_PATCHED: EffectsApplied = { outcome: "all-applied", settled: [] };

const PATCHING_NOTHING = { effects: [] };

const WRITING = {
  effects: [
    { kind: "create-directory", path: RECORDS_FOLDER },
    { kind: "create-directory", path: DEBT_FOLDER },
    { kind: "create-file", path: SETTINGS_PATH, text: "the settings format's text" },
    { kind: "create-file", path: DEBT_PATH, text: expect.any(String) },
    { kind: "create-file", path: PROJECTION_PATH, text: "projection text" },
    { kind: "replace-file", path: CONFIG_PATH, text: REWRITTEN_CONFIG, original: ORIGINAL_CONFIG },
  ],
};

const createAllWritten = (paths: {
  readonly recordsFolder: AbsolutePath;
  readonly debtFolder: AbsolutePath;
  readonly settingsPath: AbsolutePath;
  readonly debtPath: AbsolutePath;
  readonly projectionPath: AbsolutePath;
  readonly configPath: AbsolutePath;
}): EffectsApplied => ({
  outcome: "all-applied",
  settled: [
    { effect: { kind: "create-directory", path: paths.recordsFolder }, outcome: "applied" },
    { effect: { kind: "create-directory", path: paths.debtFolder }, outcome: "applied" },
    {
      effect: { kind: "create-file", path: paths.settingsPath, text: "the settings format's text" },
      outcome: "applied",
    },
    {
      effect: { kind: "create-file", path: paths.debtPath, text: "debt records" },
      outcome: "applied",
    },
    {
      effect: { kind: "create-file", path: paths.projectionPath, text: "projection text" },
      outcome: "applied",
    },
    {
      effect: {
        kind: "replace-file",
        path: paths.configPath,
        text: REWRITTEN_CONFIG,
        original: ORIGINAL_CONFIG,
      },
      outcome: "applied",
    },
  ],
});

const ROLLING_BACK = {
  writes: [
    { kind: "file-replaced", path: CONFIG_PATH, original: ORIGINAL_CONFIG },
    { kind: "file-created", path: PROJECTION_PATH },
    { kind: "file-created", path: DEBT_PATH },
    { kind: "file-created", path: SETTINGS_PATH },
    { kind: "directory-created", path: DEBT_FOLDER },
    { kind: "directory-created", path: RECORDS_FOLDER },
  ],
};

const NOTHING_TO_RESTORE = { writes: [] };

const REMOVING_VERSION_ONE = {
  effects: [
    { kind: "remove-file", path: CARVE_OUT_FILE },
    { kind: "remove-directory-if-empty", path: VERSION_ONE_RECORDS_FOLDER },
    { kind: "remove-file", path: VERSION_ONE_PROJECTION },
    { kind: "remove-file", path: VERSION_ONE_SETTINGS },
  ],
};

const createVersionOneRemoved = (paths: {
  readonly carveOutFile: AbsolutePath;
  readonly versionOneRecordsFolder: AbsolutePath;
  readonly versionOneProjection: AbsolutePath;
  readonly versionOneSettings: AbsolutePath;
}): RemovalsApplied => ({
  outcome: "all-applied",
  settled: [
    { effect: { kind: "remove-file", path: paths.carveOutFile }, outcome: "applied" },
    {
      effect: { kind: "remove-directory-if-empty", path: paths.versionOneRecordsFolder },
      outcome: "applied",
    },
    { effect: { kind: "remove-file", path: paths.versionOneProjection }, outcome: "applied" },
    { effect: { kind: "remove-file", path: paths.versionOneSettings }, outcome: "applied" },
  ],
});

const REFUSAL_PATHS = {
  repoRoot: REPO,
  versionOneProjection: VERSION_ONE_PROJECTION,
  createdSlice: CREATED_SLICE,
} as const;

const createAfterWriting = (addresses: { readonly loops: ClauseAddress }) => ({
  written: WRITTEN_FILES,
  replaced: ["eslint.config.mjs"],
  records: [
    {
      recordKind: "file-carve-out",
      clause: addresses.loops,
      file: "src/a.ts",
      newKind: "debt",
      check: { name: "loops", symptom: { ruleSet: "hone", name: "loop-keyword" } },
      holding: "stated",
    },
  ],
  drops: [],
  commandsDone: {
    removedCarried: [],
    recordedDebt: [],
    prunedDebt: [],
    prunedRecords: [],
    recountedDebt: [],
    prunedExcludes: [],
    projected: [],
  },
});

const createCarriedOver = (addresses: { readonly loops: ClauseAddress }) => ({
  ...createAfterWriting(addresses),
  removed: {
    files: [CARVE_OUT_FILE, VERSION_ONE_PROJECTION, VERSION_ONE_SETTINGS],
    folders: [VERSION_ONE_RECORDS_FOLDER],
  },
});

const TEAM_FILES = {
  teamRuleFile: "/repo/acme/rules/ACME-1/discipline.json",
  teamFolder: "/repo/acme/rules/ACME-1",
} as const;

const TEAM_LAYOUT = ["acme/rules/ACME-1/discipline.json", "acme/rules/ACME-1"] as const;

const createObsoleteProjectionUpgrade = (request: {
  readonly clauses: {
    readonly loops: ClauseAddress;
    readonly testBody: ClauseAddress;
    readonly layering: ClauseAddress;
  };
  readonly versionOne: {
    readonly carveOutFile: RepoPath;
    readonly record: RepoPath;
    readonly folder: RepoPath;
    readonly settings: RepoPath;
    readonly projection: RepoPath;
  };
  readonly versionTwo: {
    readonly settingsFile: RepoPath;
    readonly recordsFolder: RepoPath;
    readonly versionTwoProjection: RepoPath;
    readonly teamConfig: RepoPath;
  };
  readonly paths: {
    readonly repo: AbsolutePath;
    readonly settingsPath: AbsolutePath;
    readonly debtPath: AbsolutePath;
    readonly projectionPath: AbsolutePath;
    readonly configPath: AbsolutePath;
    readonly recordsFolder: AbsolutePath;
    readonly debtFolder: AbsolutePath;
    readonly carveOutFile: AbsolutePath;
    readonly versionOneRecordsFolder: AbsolutePath;
    readonly versionOneProjection: AbsolutePath;
    readonly versionOneSettings: AbsolutePath;
  };
  readonly removed: RepoPath;
  readonly eslintTs: AbsolutePath;
}) => {
  const { loops, testBody, layering } = request.clauses;
  const { carveOutFile, record, folder, settings, projection } = request.versionOne;
  const { settingsFile, recordsFolder, versionTwoProjection, teamConfig } = request.versionTwo;
  const { paths } = request;
  const carveOut = createCarveOut({ loops, file: carveOutFile });
  const files = { record, folder, settings, settingsFile, recordsFolder };
  const obsolete = {
    kind: "remove-restorable-file",
    path: request.eslintTs,
    original: CONFIG_READ.value,
  } as const;
  const answer = vi
    .fn<RecordAnswerOracle["answer"]>()
    .mockResolvedValue(createAnswered({ carveOut }));
  const apply = vi
    .fn<ProofEffects["apply"]>()
    .mockReturnValueOnce(NOTHING_PATCHED)
    .mockReturnValueOnce({
      outcome: "all-applied",
      settled: [...createAllWritten(paths).settled, { effect: obsolete, outcome: "applied" }],
    });
  const remove = vi
    .fn<RemovalEffects["remove"]>()
    .mockReturnValueOnce(createVersionOneRemoved(paths));
  const undo = vi.fn<ProofEffects["undo"]>();
  const versionTwo = vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN);
  const proofRequest: UpgradeProofRequest = {
    ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering, files }),
    queries: {
      fileText: { read: () => CONFIG_READ, exists: vi.fn<FileTextPort["exists"]>() },
      entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
      path: {
        ...recordsFolderPath(),
        join: joiningRecordsFolderFiles().mockReturnValueOnce("/repo/hone.eslint.ts"),
      },
    },
    effects: { apply, remove, undo },
    oracle: { answer },
    runs: { versionOne: async () => VERSION_ONE_PASSING, versionTwo },
    projectionFilesOf: async () =>
      createObsoleteProjectionFiles({ file: versionTwoProjection, removed: request.removed }),
    versionOneProjectionsOf: async () => createFoundProjections({ projection, teamConfig }),
  };
  return { proofRequest, carveOut, obsolete, answer, apply, remove, undo, versionTwo };
};

const createDirectiveUpgrade = (request: {
  readonly clauses: {
    readonly loops: ClauseAddress;
    readonly testBody: ClauseAddress;
    readonly layering: ClauseAddress;
  };
  readonly versionOne: {
    readonly carveOutFile: RepoPath;
    readonly record: RepoPath;
    readonly folder: RepoPath;
    readonly settings: RepoPath;
    readonly projection: RepoPath;
  };
  readonly versionTwo: {
    readonly settingsFile: RepoPath;
    readonly recordsFolder: RepoPath;
    readonly versionTwoProjection: RepoPath;
    readonly teamConfig: RepoPath;
  };
  readonly paths: {
    readonly repo: AbsolutePath;
    readonly settingsPath: AbsolutePath;
    readonly debtPath: AbsolutePath;
    readonly projectionPath: AbsolutePath;
    readonly configPath: AbsolutePath;
    readonly recordsFolder: AbsolutePath;
    readonly debtFolder: AbsolutePath;
  };
}) => {
  const { loops, testBody, layering } = request.clauses;
  const { carveOutFile, record, folder, settings, projection } = request.versionOne;
  const { settingsFile, recordsFolder, versionTwoProjection, teamConfig } = request.versionTwo;
  const { paths } = request;
  const carveOut = createCarveOut({ loops, file: carveOutFile });
  const files = { record, folder, settings, settingsFile, recordsFolder };
  const apply = vi
    .fn<ProofEffects["apply"]>()
    .mockReturnValueOnce(NOTHING_PATCHED)
    .mockReturnValueOnce(createAllWritten(paths));
  const remove = vi.fn<RemovalEffects["remove"]>();
  const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);
  const proofRequest: UpgradeProofRequest = {
    ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering, files }),
    queries: {
      fileText: { read: () => CONFIG_READ, exists: vi.fn<FileTextPort["exists"]>() },
      entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
      path: recordsFolderPath(),
    },
    effects: { apply, remove, undo },
    oracle: {
      answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(createAnswered({ carveOut })),
    },
    runs: {
      versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
      versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue({
        outcome: "ok",
        value: {
          report: {
            ...EMPTY_AFTER,
            findings: [createNamedLoopFinding({ file: carveOutFile })],
            misnamed: [
              {
                kind: "names-no-check",
                ruleId: "hone/no-such-check",
                file: carveOutFile,
                line: 3,
                text: "the text",
              },
            ],
          },
          failing: ["findings (1)"],
        },
      }),
    },
    projectionFilesOf: async () => createRootProjectionFiles({ file: versionTwoProjection }),
    versionOneProjectionsOf: async () => createFoundProjections({ projection, teamConfig }),
  };
  return { proofRequest, undo };
};

const createSingleFileUpgrade = (request: {
  readonly clauses: {
    readonly loops: ClauseAddress;
    readonly testBody: ClauseAddress;
    readonly layering: ClauseAddress;
  };
  readonly versionOne: {
    readonly carveOutFile: RepoPath;
    readonly record: RepoPath;
    readonly folder: RepoPath;
    readonly settings: RepoPath;
    readonly projection: RepoPath;
  };
  readonly versionTwo: {
    readonly settingsFile: RepoPath;
    readonly recordsFolder: RepoPath;
    readonly versionTwoProjection: RepoPath;
    readonly teamConfig: RepoPath;
  };
  readonly paths: {
    readonly repo: AbsolutePath;
    readonly settingsPath: AbsolutePath;
    readonly debtPath: AbsolutePath;
    readonly projectionPath: AbsolutePath;
    readonly configPath: AbsolutePath;
    readonly recordsFolder: AbsolutePath;
    readonly debtFolder: AbsolutePath;
    readonly versionOneProjection: AbsolutePath;
    readonly versionOneSettings: AbsolutePath;
  };
  readonly single: AbsolutePath;
  readonly recordFile: RepoPath;
}) => {
  const { loops, testBody, layering } = request.clauses;
  const { carveOutFile, record, folder, settings, projection } = request.versionOne;
  const { settingsFile, recordsFolder, versionTwoProjection, teamConfig } = request.versionTwo;
  const { paths } = request;
  const carveOut = createCarveOut({ loops, file: carveOutFile });
  const files = { record, folder, settings, settingsFile, recordsFolder };
  const apply = vi
    .fn<ProofEffects["apply"]>()
    .mockReturnValueOnce(NOTHING_PATCHED)
    .mockReturnValueOnce(createAllWritten(paths));
  const remove = vi.fn<RemovalEffects["remove"]>().mockReturnValueOnce({
    outcome: "all-applied",
    settled: [
      { effect: { kind: "remove-file", path: request.single }, outcome: "applied" },
      { effect: { kind: "remove-file", path: paths.versionOneProjection }, outcome: "applied" },
      { effect: { kind: "remove-file", path: paths.versionOneSettings }, outcome: "applied" },
    ],
  });
  const proofRequest: UpgradeProofRequest = {
    ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering, files }),
    versionOneFiles: createSingleFileLayout({ record: request.recordFile, settings }),
    queries: {
      fileText: { read: () => CONFIG_READ, exists: vi.fn<FileTextPort["exists"]>() },
      entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
      path: repositoryRootPath(),
    },
    effects: { apply, remove, undo: vi.fn<ProofEffects["undo"]>() },
    oracle: {
      answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(createAnswered({ carveOut })),
    },
    runs: {
      versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
      versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
    },
    projectionFilesOf: async () => createRootProjectionFiles({ file: versionTwoProjection }),
    versionOneProjectionsOf: async () => createFoundProjections({ projection, teamConfig }),
  };
  return { proofRequest, remove };
};

const createPrunedDebtUpgrade = (request: {
  readonly clauses: {
    readonly loops: ClauseAddress;
    readonly testBody: ClauseAddress;
    readonly layering: ClauseAddress;
  };
  readonly versionOne: {
    readonly carveOutFile: RepoPath;
    readonly record: RepoPath;
    readonly folder: RepoPath;
    readonly settings: RepoPath;
    readonly projection: RepoPath;
  };
  readonly versionTwo: {
    readonly settingsFile: RepoPath;
    readonly recordsFolder: RepoPath;
    readonly versionTwoProjection: RepoPath;
    readonly teamConfig: RepoPath;
  };
  readonly paths: {
    readonly repo: AbsolutePath;
    readonly settingsPath: AbsolutePath;
    readonly debtPath: AbsolutePath;
    readonly projectionPath: AbsolutePath;
    readonly configPath: AbsolutePath;
    readonly recordsFolder: AbsolutePath;
    readonly debtFolder: AbsolutePath;
    readonly carveOutFile: AbsolutePath;
    readonly versionOneRecordsFolder: AbsolutePath;
    readonly versionOneProjection: AbsolutePath;
    readonly versionOneSettings: AbsolutePath;
  };
  readonly debtFile: RepoPath;
  readonly goneFile: RepoPath;
}) => {
  const { loops, testBody, layering } = request.clauses;
  const { carveOutFile, record, folder, settings, projection } = request.versionOne;
  const { settingsFile, recordsFolder, versionTwoProjection, teamConfig } = request.versionTwo;
  const { paths } = request;
  const carveOut = createCarveOut({ loops, file: carveOutFile });
  const files = { record, folder, settings, settingsFile, recordsFolder };
  const prunedDebt = createPrunedDebt({
    debtFile: request.debtFile,
    goneFile: request.goneFile,
  });
  const repository = createVersionOneRepository({
    repoRoot: paths.repo,
    carveOut,
    testBody,
    layering,
    files,
  });
  const prunedDebts = { removed: [prunedDebt], recounted: [], unraised: [] };
  const pruneDebt = vi.fn<RecordCommands["pruneDebt"]>().mockResolvedValue({
    outcome: "ok",
    value: {
      changes: NOTHING_CHANGED,
      done: { debts: prunedDebts, records: [], excludes: [], fixtures: [] },
    },
  });
  const versionTwo = vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN);
  const proofRequest: UpgradeProofRequest = {
    ...repository,
    queries: {
      fileText: { read: () => CONFIG_READ, exists: vi.fn<FileTextPort["exists"]>() },
      entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
      path: recordsFolderPath(),
    },
    effects: {
      apply: vi
        .fn<ProofEffects["apply"]>()
        .mockReturnValueOnce(NOTHING_PATCHED)
        .mockReturnValueOnce(createAllWritten(paths)),
      remove: () => createVersionOneRemoved(paths),
      undo: vi.fn<ProofEffects["undo"]>(),
    },
    oracle: {
      answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(createAnswered({ carveOut })),
    },
    runs: {
      versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
      versionTwo,
    },
    recordCommands: { ...repository.recordCommands, pruneDebt },
    projectionFilesOf: async () => createRootProjectionFiles({ file: versionTwoProjection }),
    versionOneProjectionsOf: async () => createFoundProjections({ projection, teamConfig }),
  };
  return { proofRequest, prunedDebt, versionTwo };
};

const createTeamRuleSetUpgrade = (request: {
  readonly clauses: {
    readonly loops: ClauseAddress;
    readonly testBody: ClauseAddress;
    readonly layering: ClauseAddress;
  };
  readonly versionOne: {
    readonly carveOutFile: RepoPath;
    readonly record: RepoPath;
    readonly folder: RepoPath;
    readonly settings: RepoPath;
    readonly projection: RepoPath;
  };
  readonly versionTwo: {
    readonly settingsFile: RepoPath;
    readonly recordsFolder: RepoPath;
    readonly versionTwoProjection: RepoPath;
    readonly teamConfig: RepoPath;
  };
  readonly paths: {
    readonly repo: AbsolutePath;
    readonly settingsPath: AbsolutePath;
    readonly debtPath: AbsolutePath;
    readonly projectionPath: AbsolutePath;
    readonly configPath: AbsolutePath;
    readonly recordsFolder: AbsolutePath;
    readonly debtFolder: AbsolutePath;
    readonly carveOutFile: AbsolutePath;
    readonly versionOneRecordsFolder: AbsolutePath;
    readonly versionOneProjection: AbsolutePath;
    readonly versionOneSettings: AbsolutePath;
  };
  readonly team: {
    readonly teamRuleFile: AbsolutePath;
    readonly teamFolder: AbsolutePath;
    readonly removedRule: RepoPath;
    readonly removedFolder: RepoPath;
  };
}) => {
  const { loops, testBody, layering } = request.clauses;
  const { carveOutFile, record, folder, settings, projection } = request.versionOne;
  const { settingsFile, recordsFolder, versionTwoProjection, teamConfig } = request.versionTwo;
  const { paths, team } = request;
  const carveOut = createCarveOut({ loops, file: carveOutFile });
  const files = { record, folder, settings, settingsFile, recordsFolder };
  const apply = vi
    .fn<ProofEffects["apply"]>()
    .mockReturnValueOnce(NOTHING_PATCHED)
    .mockReturnValueOnce(createAllWritten(paths));
  const remove = vi.fn<RemovalEffects["remove"]>().mockReturnValueOnce({
    outcome: "all-applied",
    settled: [
      ...createVersionOneRemoved(paths).settled,
      { effect: { kind: "remove-file", path: team.teamRuleFile }, outcome: "applied" },
      {
        effect: { kind: "remove-directory-if-empty", path: team.teamFolder },
        outcome: "applied",
      },
    ],
  });
  const proofRequest: UpgradeProofRequest = {
    ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering, files }),
    queries: {
      fileText: { read: () => CONFIG_READ, exists: vi.fn<FileTextPort["exists"]>() },
      entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
      path: teamRuleSetPath(),
    },
    effects: { apply, remove, undo: vi.fn<ProofEffects["undo"]>() },
    oracle: {
      answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(createAnswered({ carveOut })),
    },
    runs: { versionOne: async () => VERSION_ONE_PASSING, versionTwo: async () => AFTER_RUN },
    projectionFilesOf: async () => createRootProjectionFiles({ file: versionTwoProjection }),
    versionOneProjectionsOf: async () => createFoundProjections({ projection, teamConfig }),
    ruleSetLayout: { removed: [team.removedRule], folders: [team.removedFolder] },
  };
  return { proofRequest, remove };
};

describe("upgradeProof", () => {
  it("carries the settings the plan dropped into what it reports", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const files = { record, folder, settings, settingsFile, recordsFolder };
    const carveOut = createCarveOut({ loops, file: carveOutFile });
    const answered = createAnswered({ carveOut });
    const paths = REMOVAL_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);
    apply.mockReturnValueOnce(createAllWritten(paths));
    const remove = vi
      .fn<RemovalEffects["remove"]>()
      .mockReturnValueOnce(createVersionOneRemoved(paths));
    const repository = createVersionOneRepository({
      repoRoot: paths.repo,
      carveOut,
      testBody,
      layering,
      files,
    });
    const reading = createReading({ carveOut });

    const proof = await upgradeProof({
      ...repository,
      reading: {
        ...reading,
        selection: { ...reading.selection, fileExceptionWhyChains: "optional" },
      },
      queries: {
        fileText: { read: () => CONFIG_READ, exists: vi.fn<FileTextPort["exists"]>() },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: recordsFolderPath(),
      },
      effects: { apply, remove, undo: vi.fn<ProofEffects["undo"]>() },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: { versionOne: async () => VERSION_ONE_PASSING, versionTwo: async () => AFTER_RUN },
      projectionFilesOf: async () => createRootProjectionFiles({ file: versionTwoProjection }),
      versionOneProjectionsOf: async () => createFoundProjections({ projection, teamConfig }),
    });
    assert(proof.outcome === "ok");
    const { drops } = proof.value;

    expect(drops).toEqual([{ kind: "file-exception-why-chains", value: "optional" }]);
  });

  it("writes the version 2 files, runs the record commands over them, finds this version's check passes over what it wrote and removes the version 1 files", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const files = { record, folder, settings, settingsFile, recordsFolder };
    const carveOut = createCarveOut({ loops, file: carveOutFile });
    const answered = createAnswered({ carveOut });
    const carriedOver = createCarriedOver({ loops });
    const paths = REMOVAL_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);
    const remove = vi
      .fn<RemovalEffects["remove"]>()
      .mockReturnValueOnce(createVersionOneRemoved(paths));
    apply.mockReturnValueOnce(createAllWritten(paths));

    const proof = upgradeProof({
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering, files }),
      queries: {
        fileText: { read: () => CONFIG_READ, exists: vi.fn<FileTextPort["exists"]>() },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: recordsFolderPath(),
      },
      effects: { apply, remove, undo: vi.fn<ProofEffects["undo"]>() },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: { versionOne: async () => VERSION_ONE_PASSING, versionTwo: async () => AFTER_RUN },
      projectionFilesOf: async () => createRootProjectionFiles({ file: versionTwoProjection }),
      versionOneProjectionsOf: async () => createFoundProjections({ projection, teamConfig }),
    });

    await expect(proof).resolves.toEqual({ outcome: "ok", value: carriedOver });
  });

  it("writes the version 2 settings at the settings file it is handed", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const files = { record, folder, settings, settingsFile, recordsFolder };
    const carveOut = createCarveOut({ loops, file: carveOutFile });
    const answered = createAnswered({ carveOut });
    const paths = REMOVAL_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const handed = createRepoPath("config/hone.config.json");
    assert(handed.outcome === "ok");
    const join = joiningRecordsFolderFiles();

    await upgradeProof({
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering, files }),
      settingsFile: handed.value,
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: pathOver({
          join,
          relative: vi.fn<PathPort["relative"]>().mockReturnValue(IN_RECORDS_FOLDER),
        }),
      },
      effects: {
        apply: vi
          .fn<ProofEffects["apply"]>()
          .mockReturnValueOnce(NOTHING_PATCHED)
          .mockReturnValueOnce(createAllWritten(paths)),
        remove: () => createVersionOneRemoved(paths),
        undo: vi.fn<ProofEffects["undo"]>(),
      },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
      projectionFilesOf: vi
        .fn<ProjectionFilesOf>()
        .mockResolvedValue(createRootProjectionFiles({ file: versionTwoProjection })),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(createFoundProjections({ projection, teamConfig })),
    });
    const [settingsJoin] = join.mock.calls;

    expect(settingsJoin).toEqual([{ segments: ["/repo", "config/hone.config.json"] }]);
  });

  it("plans the version 2 debt records in the records folder it is handed", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const files = { record, folder, settings, settingsFile, recordsFolder };
    const carveOut = createCarveOut({ loops, file: carveOutFile });
    const answered = createAnswered({ carveOut });
    const paths = REMOVAL_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const handed = createRepoPath("config/records");
    assert(handed.outcome === "ok");
    const join = joiningRecordsFolderFiles();

    await upgradeProof({
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering, files }),
      recordsFolder: handed.value,
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: pathOver({
          join,
          relative: vi.fn<PathPort["relative"]>().mockReturnValue(IN_RECORDS_FOLDER),
        }),
      },
      effects: {
        apply: vi
          .fn<ProofEffects["apply"]>()
          .mockReturnValueOnce(NOTHING_PATCHED)
          .mockReturnValueOnce(createAllWritten(paths)),
        remove: () => createVersionOneRemoved(paths),
        undo: vi.fn<ProofEffects["undo"]>(),
      },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
      projectionFilesOf: vi
        .fn<ProjectionFilesOf>()
        .mockResolvedValue(createRootProjectionFiles({ file: versionTwoProjection })),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(createFoundProjections({ projection, teamConfig })),
    });

    expect(join).toHaveBeenCalledWith({
      segments: ["/repo", "config/records/debt/loop-keyword.json"],
    });
  });

  it("refuses before measuring when the engine cannot map a tracked version 1 projection's imports, applying nothing", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_LAYOUT_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder] = twoFiles.value;
    const files = { record, folder, settings, settingsFile, recordsFolder };
    const carveOut = createCarveOut({ loops, file: carveOutFile });
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const original = 'import piece0 from "./cd2.eslint-plugin.js";\n';
    const unmapped: LoadFailure = { kind: "unexpected-error", detail: "no check draws on cd2" };
    const mapImports = vi.fn<VersionOneImportsMapping>();
    mapImports.mockResolvedValueOnce({ outcome: "failed", error: unmapped });
    const apply = vi.fn<ProofEffects["apply"]>();
    const remove = vi.fn<RemovalEffects["remove"]>();
    const projectionsOf = vi.fn<VersionOneProjectionsOf>();

    const proven = await upgradeProof({
      ...createVersionOneRepository({ repoRoot: repo.value, carveOut, testBody, layering, files }),
      trackedPaths: [projection],
      mapVersionOneImports: mapImports,
      queries: {
        fileText: { read: () => ({ outcome: "ok", value: original }), exists: () => "present" },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
        path: repositoryRootPath(),
      },
      effects: { apply, remove, undo: vi.fn<ProofEffects["undo"]>() },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>() },
      runs: { versionOne: async () => VERSION_ONE_PASSING, versionTwo: async () => AFTER_RUN },
      projectionFilesOf: vi.fn<ProjectionFilesOf>(),
      versionOneProjectionsOf: projectionsOf,
    });
    const applied = [apply.mock.calls, remove.mock.calls];
    const calls = [mapImports.mock.calls, applied, projectionsOf.mock.calls];

    expect({ proven, calls }).toEqual({
      proven: {
        outcome: "failed",
        error: {
          kind: "version-one-imports-unmapped",
          file: "disciplines.eslint.mjs",
          failure: unmapped,
          unrestored: [],
          removedByVersionOne: [],
        },
      },
      calls: [[[{ file: "disciplines.eslint.mjs", text: original }]], [[], []], []],
    });
  });

  it("asks the oracle about each record, applies the patching, then the writes and obsolete projection removal, then applies the removal", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const paths = REMOVAL_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const removed = createRepoPath("hone.eslint.ts");
    assert(removed.outcome === "ok");
    const eslintTs = createAbsoluteRoot("/repo/hone.eslint.ts");
    assert(eslintTs.outcome === "ok");
    const { proofRequest, carveOut, obsolete, answer, apply, remove } =
      createObsoleteProjectionUpgrade({
        clauses: { loops, testBody, layering },
        versionOne: { carveOutFile, record, folder, settings, projection },
        versionTwo: { settingsFile, recordsFolder, versionTwoProjection, teamConfig },
        paths,
        removed: removed.value,
        eslintTs: eslintTs.value,
      });

    await upgradeProof(proofRequest);

    expect([answer.mock.calls, apply.mock.calls, remove.mock.calls]).toEqual([
      [[{ records: [carveOut] }]],
      [[PATCHING_NOTHING], [{ effects: [...WRITING.effects, obsolete] }]],
      [[REMOVING_VERSION_ONE]],
    ]);
  });

  it("runs version 2 over every file it created when it removes an obsolete projection, undoing nothing", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const paths = REMOVAL_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const removed = createRepoPath("hone.eslint.ts");
    assert(removed.outcome === "ok");
    const eslintTs = createAbsoluteRoot("/repo/hone.eslint.ts");
    assert(eslintTs.outcome === "ok");
    const { proofRequest, undo, versionTwo } = createObsoleteProjectionUpgrade({
      clauses: { loops, testBody, layering },
      versionOne: { carveOutFile, record, folder, settings, projection },
      versionTwo: { settingsFile, recordsFolder, versionTwoProjection, teamConfig },
      paths,
      removed: removed.value,
      eslintTs: eslintTs.value,
    });

    await upgradeProof(proofRequest);

    expect([versionTwo.mock.calls, undo.mock.calls]).toEqual([[[{ written: WRITTEN_FILES }]], []]);
  });

  it("asks whether each planned file and each of its folders exists, and reads the config it replaces, before writing", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const files = { record, folder, settings, settingsFile, recordsFolder };
    const carveOut = createCarveOut({ loops, file: carveOutFile });
    const answered = createAnswered({ carveOut });
    const paths = REMOVAL_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const kindOf = kindsOfEveryPlannedFileNew();
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ);

    await upgradeProof({
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering, files }),
      queries: {
        fileText: { read, exists: vi.fn<FileTextPort["exists"]>() },
        entryKind: { kindOf },
        path: recordsFolderPath(),
      },
      effects: {
        apply: vi
          .fn<ProofEffects["apply"]>()
          .mockReturnValueOnce(NOTHING_PATCHED)
          .mockReturnValueOnce(createAllWritten(paths)),
        remove: () => createVersionOneRemoved(paths),
        undo: vi.fn<ProofEffects["undo"]>(),
      },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: { versionOne: async () => VERSION_ONE_PASSING, versionTwo: async () => AFTER_RUN },
      projectionFilesOf: async () => createRootProjectionFiles({ file: versionTwoProjection }),
      versionOneProjectionsOf: async () => createFoundProjections({ projection, teamConfig }),
    });

    expect([kindOf.mock.calls, read.mock.calls]).toEqual([
      [
        [{ path: paths.settingsPath }],
        [{ path: paths.debtPath }],
        [{ path: paths.projectionPath }],
        [{ path: paths.repo }],
        [{ path: paths.debtFolder }],
        [{ path: paths.recordsFolder }],
        [{ path: paths.repo }],
        [{ path: paths.repo }],
      ],
      [[{ path: paths.configPath }]],
    ]);
  });

  it("removes a team rule set's version 1 files after the settings file", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const paths = REMOVAL_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const team = TEAM_FILES;
    assert(isEveryValue(team, isAbsolutePath));
    const { teamRuleFile, teamFolder } = team;
    const teamLayout = everyOk({ entries: TEAM_LAYOUT, resolve: createRepoPath });
    assert(teamLayout.outcome === "ok");
    const [removedRule, removedFolder] = teamLayout.value;
    const { proofRequest } = createTeamRuleSetUpgrade({
      clauses: { loops, testBody, layering },
      versionOne: { carveOutFile, record, folder, settings, projection },
      versionTwo: { settingsFile, recordsFolder, versionTwoProjection, teamConfig },
      paths,
      team: { teamRuleFile, teamFolder, removedRule, removedFolder },
    });

    const proof = await upgradeProof(proofRequest);
    assert(proof.outcome === "ok");

    expect(proof.value.removed.files).toEqual([
      CARVE_OUT_FILE,
      VERSION_ONE_PROJECTION,
      VERSION_ONE_SETTINGS,
      teamRuleFile,
    ]);
  });

  it("removes the team folders it emptied after the version 1 folder", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const paths = REMOVAL_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const team = TEAM_FILES;
    assert(isEveryValue(team, isAbsolutePath));
    const { teamRuleFile, teamFolder } = team;
    const teamLayout = everyOk({ entries: TEAM_LAYOUT, resolve: createRepoPath });
    assert(teamLayout.outcome === "ok");
    const [removedRule, removedFolder] = teamLayout.value;
    const { proofRequest } = createTeamRuleSetUpgrade({
      clauses: { loops, testBody, layering },
      versionOne: { carveOutFile, record, folder, settings, projection },
      versionTwo: { settingsFile, recordsFolder, versionTwoProjection, teamConfig },
      paths,
      team: { teamRuleFile, teamFolder, removedRule, removedFolder },
    });

    const proof = await upgradeProof(proofRequest);
    assert(proof.outcome === "ok");

    expect(proof.value.removed.folders).toEqual([VERSION_ONE_RECORDS_FOLDER, teamFolder]);
  });

  it("applies the removal of a team rule set's version 1 files after the settings file, then the team folders it emptied", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const paths = REMOVAL_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const team = TEAM_FILES;
    assert(isEveryValue(team, isAbsolutePath));
    const { teamRuleFile, teamFolder } = team;
    const teamLayout = everyOk({ entries: TEAM_LAYOUT, resolve: createRepoPath });
    assert(teamLayout.outcome === "ok");
    const [removedRule, removedFolder] = teamLayout.value;
    const { proofRequest, remove } = createTeamRuleSetUpgrade({
      clauses: { loops, testBody, layering },
      versionOne: { carveOutFile, record, folder, settings, projection },
      versionTwo: { settingsFile, recordsFolder, versionTwoProjection, teamConfig },
      paths,
      team: { teamRuleFile, teamFolder, removedRule, removedFolder },
    });

    await upgradeProof(proofRequest);

    expect(remove.mock.calls[0]).toEqual([
      {
        effects: [
          ...REMOVING_VERSION_ONE.effects,
          { kind: "remove-file", path: teamRuleFile },
          { kind: "remove-directory-if-empty", path: teamFolder },
        ],
      },
    ]);
  });

  it("removes the declaration file beside a version 1 projection with the projection", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const files = { record, folder, settings, settingsFile, recordsFolder };
    const carveOut = createCarveOut({ loops, file: carveOutFile });
    const answered = createAnswered({ carveOut });
    const paths = REMOVAL_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present");
    const declarationRoot = createAbsoluteRoot("/repo/disciplines.eslint.d.mts");
    assert(declarationRoot.outcome === "ok");
    const declaration = declarationRoot.value;
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(NOTHING_PATCHED)
      .mockReturnValueOnce(createAllWritten(paths));
    const remove = vi
      .fn<RemovalEffects["remove"]>()
      .mockReturnValueOnce(createVersionOneRemoved(paths));

    await upgradeProof({
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering, files }),
      queries: {
        fileText: { read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ), exists },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: recordsFolderPath(),
      },
      effects: { apply, remove, undo: vi.fn<ProofEffects["undo"]>() },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: { versionOne: async () => VERSION_ONE_PASSING, versionTwo: async () => AFTER_RUN },
      projectionFilesOf: vi
        .fn<ProjectionFilesOf>()
        .mockResolvedValue(createRootProjectionFiles({ file: versionTwoProjection })),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(createFoundProjections({ projection, teamConfig })),
    });

    expect([exists.mock.calls, remove.mock.calls[0]]).toEqual([
      [[{ path: declaration }]],
      [
        {
          effects: [
            { kind: "remove-file", path: paths.carveOutFile },
            { kind: "remove-directory-if-empty", path: paths.versionOneRecordsFolder },
            { kind: "remove-file", path: paths.versionOneProjection },
            { kind: "remove-file", path: declaration },
            { kind: "remove-file", path: paths.versionOneSettings },
          ],
        },
      ],
    ]);
  });

  describe.each<{
    readonly name: string;
    readonly versionOneRuns: readonly (readonly [])[];
    readonly createScenario: (built: {
      readonly loops: ClauseAddress;
      readonly carveOut: FileCarveOutRecord;
    }) => {
      readonly answered: Awaited<ReturnType<RecordAnswerOracle["answer"]>>;
      readonly before: Awaited<ReturnType<ProofRuns["versionOne"]>>;
      readonly error: ProofRefusal;
    };
  }>([
    {
      name: "a repository version 1 already reports uncovered",
      versionOneRuns: [[]],
      createScenario: ({ loops, carveOut }) => ({
        answered: createAnswered({ carveOut }),
        before: { outcome: "ok", value: { ...VERSION_ONE_PASSING.value, uncovered: [loops] } },
        error: {
          kind: "version-one-uncovered",
          clauses: [loops],
          unrestored: [],
          removedByVersionOne: [],
        },
      }),
    },
    {
      name: "a version 1 run that fails",
      versionOneRuns: [[]],
      createScenario: ({ carveOut }) => ({
        answered: createAnswered({ carveOut }),
        before: { outcome: "failed", error: { kind: "run-failed", detail: "no selection" } },
        error: {
          kind: "version-one-run-failed",
          failure: { kind: "run-failed", detail: "no selection" },
          unrestored: [],
          removedByVersionOne: [],
        },
      }),
    },
    {
      name: "an oracle that cannot answer",
      versionOneRuns: [],
      createScenario: () => ({
        answered: {
          outcome: "failed",
          error: { kind: "check-without-projected-rule", check: "loop-keyword#loops" },
        },
        before: VERSION_ONE_PASSING,
        error: {
          kind: "oracle-failed",
          failure: { kind: "check-without-projected-rule", check: "loop-keyword#loops" },
          unrestored: [],
          removedByVersionOne: [],
        },
      }),
    },
    {
      name: "a doubly held pair",
      versionOneRuns: [],
      createScenario: ({ carveOut }) => ({
        answered: {
          outcome: "failed",
          error: {
            kind: "record-doubly-held",
            clause: "CD-15#loops",
            file: carveOut.file,
          },
        },
        before: VERSION_ONE_PASSING,
        error: {
          kind: "oracle-failed",
          failure: {
            kind: "record-doubly-held",
            clause: "CD-15#loops",
            file: carveOut.file,
          },
          unrestored: [],
          removedByVersionOne: [],
        },
      }),
    },
  ])(
    "refuses, writing nothing more and undoing what version 1's own project rewrote and created, $name",
    ({ createScenario, versionOneRuns }) => {
      it("reports the refusal and runs version 2 never", async () => {
        const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
        assert(addresses.outcome === "ok");
        const [loops, testBody, layering] = addresses.value;
        const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
        assert(oneFiles.outcome === "ok");
        const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
        const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
        assert(twoFiles.outcome === "ok");
        const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
        const files = { record, folder, settings, settingsFile, recordsFolder };
        const found = createFoundProjections({ projection, teamConfig });
        const carveOut = createCarveOut({ loops, file: carveOutFile });
        const { answered, before, error } = createScenario({ loops, carveOut });
        const paths = REFUSAL_PATHS;
        assert(isEveryValue(paths, isAbsolutePath));
        const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);
        const remove = vi.fn<RemovalEffects["remove"]>();
        const versionOne = vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(before);
        const versionTwo = vi.fn<ProofRuns["versionTwo"]>();
        const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);
        const answer = vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered);
        const versionOneProjectionsOf = vi.fn<VersionOneProjectionsOf>().mockResolvedValue({
          ...found,
          written: [
            { kind: "file-replaced", path: paths.versionOneProjection, original: "drifted" },
            { kind: "file-created", path: paths.createdSlice },
          ],
        });

        const proven = await upgradeProof({
          ...createVersionOneRepository({
            repoRoot: paths.repoRoot,
            carveOut,
            testBody,
            layering,
            files,
          }),
          queries: {
            fileText: { read: () => CONFIG_READ, exists: vi.fn<FileTextPort["exists"]>() },
            entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
            path: recordsFolderPath(),
          },
          effects: { apply, remove, undo },
          oracle: { answer },
          runs: { versionOne, versionTwo },
          projectionFilesOf: async () => createRootProjectionFiles({ file: versionTwoProjection }),
          versionOneProjectionsOf,
        });

        const versionOneCalls = versionOne.mock.calls;
        const versionTwoCalls = versionTwo.mock.calls;

        expect({ proven, versionOneCalls, versionTwoCalls }).toEqual({
          proven: { outcome: "failed", error },
          versionOneCalls: versionOneRuns,
          versionTwoCalls: [],
        });
      });

      it("undoes what version 1's own project rewrote and created", async () => {
        const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
        assert(addresses.outcome === "ok");
        const [loops, testBody, layering] = addresses.value;
        const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
        assert(oneFiles.outcome === "ok");
        const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
        const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
        assert(twoFiles.outcome === "ok");
        const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
        const files = { record, folder, settings, settingsFile, recordsFolder };
        const found = createFoundProjections({ projection, teamConfig });
        const carveOut = createCarveOut({ loops, file: carveOutFile });
        const { answered, before } = createScenario({ loops, carveOut });
        const paths = REFUSAL_PATHS;
        assert(isEveryValue(paths, isAbsolutePath));
        const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);
        const versionOne = vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(before);
        const versionTwo = vi.fn<ProofRuns["versionTwo"]>();
        const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);
        const answer = vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered);
        const versionOneProjectionsOf = vi.fn<VersionOneProjectionsOf>().mockResolvedValue({
          ...found,
          written: [
            { kind: "file-replaced", path: paths.versionOneProjection, original: "drifted" },
            { kind: "file-created", path: paths.createdSlice },
          ],
        });

        await upgradeProof({
          ...createVersionOneRepository({
            repoRoot: paths.repoRoot,
            carveOut,
            testBody,
            layering,
            files,
          }),
          queries: {
            fileText: { read: () => CONFIG_READ, exists: vi.fn<FileTextPort["exists"]>() },
            entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
            path: recordsFolderPath(),
          },
          effects: { apply, remove: vi.fn<RemovalEffects["remove"]>(), undo },
          oracle: { answer },
          runs: { versionOne, versionTwo },
          projectionFilesOf: async () => createRootProjectionFiles({ file: versionTwoProjection }),
          versionOneProjectionsOf,
        });

        const undone = undo.mock.calls;

        expect(undone).toEqual([
          [
            {
              writes: [
                { kind: "file-created", path: paths.createdSlice },
                { kind: "file-replaced", path: paths.versionOneProjection, original: "drifted" },
              ],
            },
          ],
        ]);
      });

      it("applies nothing more, having projected before it measured", async () => {
        const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
        assert(addresses.outcome === "ok");
        const [loops, testBody, layering] = addresses.value;
        const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
        assert(oneFiles.outcome === "ok");
        const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
        const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
        assert(twoFiles.outcome === "ok");
        const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
        const files = { record, folder, settings, settingsFile, recordsFolder };
        const found = createFoundProjections({ projection, teamConfig });
        const carveOut = createCarveOut({ loops, file: carveOutFile });
        const { answered, before } = createScenario({ loops, carveOut });
        const paths = REFUSAL_PATHS;
        assert(isEveryValue(paths, isAbsolutePath));
        const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);
        const remove = vi.fn<RemovalEffects["remove"]>();
        const versionOne = vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(before);
        const versionTwo = vi.fn<ProofRuns["versionTwo"]>();
        const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);
        const answer = vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered);
        const versionOneProjectionsOf = vi.fn<VersionOneProjectionsOf>().mockResolvedValue({
          ...found,
          written: [
            { kind: "file-replaced", path: paths.versionOneProjection, original: "drifted" },
            { kind: "file-created", path: paths.createdSlice },
          ],
        });

        await upgradeProof({
          ...createVersionOneRepository({
            repoRoot: paths.repoRoot,
            carveOut,
            testBody,
            layering,
            files,
          }),
          queries: {
            fileText: { read: () => CONFIG_READ, exists: vi.fn<FileTextPort["exists"]>() },
            entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
            path: recordsFolderPath(),
          },
          effects: { apply, remove, undo },
          oracle: { answer },
          runs: { versionOne, versionTwo },
          projectionFilesOf: async () => createRootProjectionFiles({ file: versionTwoProjection }),
          versionOneProjectionsOf,
        });

        const applied = [apply.mock.calls, remove.mock.calls];
        const projectedBeforeMeasuring =
          versionOneProjectionsOf.mock.invocationCallOrder[0] < answer.mock.invocationCallOrder[0];

        expect({ applied, projectedBeforeMeasuring }).toEqual({
          applied: [[[PATCHING_NOTHING]], []],
          projectedBeforeMeasuring: true,
        });
      });
    },
  );

  it.each([
    {
      name: "a finding",
      section: "findings",
      entry: {
        anchor: { line: 3, column: 1 },
        snippet: "loop at the anchor",
        mechanism: AUDIT,
      },
    },
    {
      name: "an unrecorded exception",
      section: "unrecorded",
      entry: { kind: "config-override", mechanism: AUDIT },
    },
    {
      name: "a stale record",
      section: "stale",
      entry: { kind: "file-carve-out", mechanism: AUDIT, reason: "legacy loop" },
    },
  ] as const)(
    "continues to this version's check when version 1 reports $name",
    async ({ section, entry }) => {
      const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
      assert(addresses.outcome === "ok");
      const [loops, testBody, layering] = addresses.value;
      const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
      assert(oneFiles.outcome === "ok");
      const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
      const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
      assert(twoFiles.outcome === "ok");
      const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
      const files = { record, folder, settings, settingsFile, recordsFolder };
      const carveOut = createCarveOut({ loops, file: carveOutFile });
      const answered = createAnswered({ carveOut });
      const carriedOver = createCarriedOver({ loops });
      const paths = REMOVAL_PATHS;
      assert(isEveryValue(paths, isAbsolutePath));
      const versionTwo = vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN);

      const proven = await upgradeProof({
        ...createVersionOneRepository({
          repoRoot: paths.repo,
          carveOut,
          testBody,
          layering,
          files,
        }),
        queries: {
          fileText: { read: () => CONFIG_READ, exists: vi.fn<FileTextPort["exists"]>() },
          entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
          path: recordsFolderPath(),
        },
        effects: {
          apply: vi
            .fn<ProofEffects["apply"]>()
            .mockReturnValueOnce(NOTHING_PATCHED)
            .mockReturnValueOnce(createAllWritten(paths)),
          remove: () => createVersionOneRemoved(paths),
          undo: vi.fn<ProofEffects["undo"]>(),
        },
        oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
        runs: {
          versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue({
            outcome: "ok",
            value: {
              ...VERSION_ONE_PASSING.value,
              [section]: [{ ...entry, file: carveOutFile, clause: loops }],
            },
          }),
          versionTwo,
        },
        projectionFilesOf: async () => createRootProjectionFiles({ file: versionTwoProjection }),
        versionOneProjectionsOf: async () => createFoundProjections({ projection, teamConfig }),
      });

      expect({ proven, checkedOver: versionTwo.mock.calls }).toEqual({
        proven: { outcome: "ok", value: carriedOver },
        checkedOver: [[{ written: WRITTEN_FILES }]],
      });
    },
  );

  it("refuses, writing nothing and running nothing more, when a file it would write already exists", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const files = { record, folder, settings, settingsFile, recordsFolder };
    const carveOut = createCarveOut({ loops, file: carveOutFile });
    const answered = createAnswered({ carveOut });
    const roots = { repo: REPO, settingsPath: SETTINGS_PATH } as const;
    assert(isEveryValue(roots, isAbsolutePath));
    const { repo, settingsPath } = roots;
    const kindOf = kindsOfExistingFirstFile();
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);
    const remove = vi.fn<RemovalEffects["remove"]>();
    const versionTwo = vi.fn<ProofRuns["versionTwo"]>();

    const proof = upgradeProof({
      ...createVersionOneRepository({ repoRoot: repo, carveOut, testBody, layering, files }),
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf },
        path: recordsFolderPath(),
      },
      effects: { apply, remove, undo: vi.fn<ProofEffects["undo"]>().mockReturnValue([]) },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo,
      },
      projectionFilesOf: vi
        .fn<ProjectionFilesOf>()
        .mockResolvedValue(createRootProjectionFiles({ file: versionTwoProjection })),
      versionOneProjectionsOf: async () => createFoundProjections({ projection, teamConfig }),
    });

    await expect(proof).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "write-refused",
        failure: { kind: "path-already-exists", path: settingsPath },
        unrestored: [],
        removedByVersionOne: [],
      },
    });
    expect([kindOf.mock.calls, apply.mock.calls, remove.mock.calls, versionTwo.mock.calls]).toEqual(
      [[[{ path: settingsPath }]], [[PATCHING_NOTHING]], [], []],
    );
  });

  it("undoes what it wrote, newest first, when the version 2 run fails, and removes nothing", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const files = { record, folder, settings, settingsFile, recordsFolder };
    const carveOut = createCarveOut({ loops, file: carveOutFile });
    const answered = createAnswered({ carveOut });
    const paths = WRITTEN_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(NOTHING_PATCHED)
      .mockReturnValueOnce(createAllWritten(paths));
    const remove = vi.fn<RemovalEffects["remove"]>();

    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);

    const proof = upgradeProof({
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering, files }),
      queries: {
        fileText: { read: () => CONFIG_READ, exists: vi.fn<FileTextPort["exists"]>() },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: recordsFolderPath(),
      },
      effects: { apply, remove, undo },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue({
          outcome: "failed",
          error: { kind: "run-failed", detail: "config unreadable" },
        }),
      },
      projectionFilesOf: async () => createRootProjectionFiles({ file: versionTwoProjection }),
      versionOneProjectionsOf: async () => createFoundProjections({ projection, teamConfig }),
    });

    await expect(proof).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "version-two-run-failed",
        failure: { kind: "run-failed", detail: "config unreadable" },
        unrestored: [],
        removedByVersionOne: [],
      },
    });
    expect([apply.mock.calls, remove.mock.calls, undo.mock.calls]).toEqual([
      [[PATCHING_NOTHING], [WRITING]],
      [],
      [[ROLLING_BACK], [NOTHING_TO_RESTORE]],
    ]);
  });

  it("runs the record commands over what it wrote and reports the records it mapped with what the commands did", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const paths = REMOVAL_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const prunedFiles = everyOk({
      entries: ["hone-records/debt/loop-keyword.json", "src/gone.ts"] as const,
      resolve: createRepoPath,
    });
    assert(prunedFiles.outcome === "ok");
    const [debtFile, goneFile] = prunedFiles.value;
    const carriedOver = createCarriedOver({ loops });
    const { proofRequest, prunedDebt } = createPrunedDebtUpgrade({
      clauses: { loops, testBody, layering },
      versionOne: { carveOutFile, record, folder, settings, projection },
      versionTwo: { settingsFile, recordsFolder, versionTwoProjection, teamConfig },
      paths,
      debtFile,
      goneFile,
    });

    const proven = await upgradeProof(proofRequest);

    expect(proven).toEqual({
      outcome: "ok",
      value: {
        ...carriedOver,
        commandsDone: { ...carriedOver.commandsDone, prunedDebt: [prunedDebt] },
      },
    });
  });

  it("runs the check over every file the record commands left", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const paths = REMOVAL_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const prunedFiles = everyOk({
      entries: ["hone-records/debt/loop-keyword.json", "src/gone.ts"] as const,
      resolve: createRepoPath,
    });
    assert(prunedFiles.outcome === "ok");
    const [debtFile, goneFile] = prunedFiles.value;
    const { proofRequest, versionTwo } = createPrunedDebtUpgrade({
      clauses: { loops, testBody, layering },
      versionOne: { carveOutFile, record, folder, settings, projection },
      versionTwo: { settingsFile, recordsFolder, versionTwoProjection, teamConfig },
      paths,
      debtFile,
      goneFile,
    });

    await upgradeProof(proofRequest);

    expect(versionTwo.mock.calls).toEqual([[{ written: WRITTEN_FILES }]]);
  });

  it("undoes what it wrote and gives the check's failing lines when this version's check fails, removing nothing", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const files = { record, folder, settings, settingsFile, recordsFolder };
    const carveOut = createCarveOut({ loops, file: carveOutFile });
    const paths = WRITTEN_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(NOTHING_PATCHED)
      .mockReturnValueOnce(createAllWritten(paths));
    const remove = vi.fn<RemovalEffects["remove"]>();

    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);

    const proven = await upgradeProof({
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering, files }),
      queries: {
        fileText: { read: () => CONFIG_READ, exists: vi.fn<FileTextPort["exists"]>() },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: recordsFolderPath(),
      },
      effects: { apply, remove, undo },
      oracle: { answer: async () => createAnswered({ carveOut }) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue({
          outcome: "ok",
          value: {
            report: { ...EMPTY_AFTER, findings: [createNamedLoopFinding({ file: carveOutFile })] },
            failing: ["findings (1)", "the finding's line"],
          },
        }),
      },
      projectionFilesOf: async () => createRootProjectionFiles({ file: versionTwoProjection }),
      versionOneProjectionsOf: async () => createFoundProjections({ projection, teamConfig }),
    });

    expect([proven, apply.mock.calls, remove.mock.calls, undo.mock.calls]).toEqual([
      {
        outcome: "failed",
        error: {
          kind: "check-failed",
          failing: ["findings (1)", "the finding's line"],
          unrestored: [],
          removedByVersionOne: [],
        },
      },
      [[PATCHING_NOTHING], [WRITING]],
      [],
      [[ROLLING_BACK], [NOTHING_TO_RESTORE]],
    ]);
  });

  it("stops at a record command that fails, running no later record command and no check", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const files = { record, folder, settings, settingsFile, recordsFolder };
    const carveOut = createCarveOut({ loops, file: carveOutFile });
    const answered = createAnswered({ carveOut });
    const paths = WRITTEN_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const request = { repoRoot: paths.repo, carveOut, testBody, layering, files };
    const repository = createVersionOneRepository(request);
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);
    const versionTwo = vi.fn<ProofRuns["versionTwo"]>();
    const recordDebt = vi
      .fn<RecordCommands["recordDebt"]>()
      .mockResolvedValue({ outcome: "failed", error: CONFIG_ABSENT });
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);
    const remove = vi.fn<RemovalEffects["remove"]>();
    apply.mockReturnValueOnce(createAllWritten(paths));

    const proven = await upgradeProof({
      ...repository,
      queries: {
        fileText: { read: () => CONFIG_READ, exists: vi.fn<FileTextPort["exists"]>() },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: recordsFolderPath(),
      },
      effects: { apply, remove, undo },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: { versionOne: async () => VERSION_ONE_PASSING, versionTwo },
      recordCommands: { ...repository.recordCommands, recordDebt },
      projectionFilesOf: async () => createRootProjectionFiles({ file: versionTwoProjection }),
      versionOneProjectionsOf: async () => createFoundProjections({ projection, teamConfig }),
    });

    const checked = versionTwo.mock.calls;

    expect({ proven, checked }).toEqual({
      proven: {
        outcome: "failed",
        error: {
          kind: "record-command-failed",
          command: "record-debt",
          failure: CONFIG_ABSENT,
          unrestored: [],
          removedByVersionOne: [],
        },
      },
      checked: [],
    });
  });

  it("undoes what it wrote when a record command fails", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const files = { record, folder, settings, settingsFile, recordsFolder };
    const carveOut = createCarveOut({ loops, file: carveOutFile });
    const answered = createAnswered({ carveOut });
    const paths = WRITTEN_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const request = { repoRoot: paths.repo, carveOut, testBody, layering, files };
    const repository = createVersionOneRepository(request);
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);
    const versionTwo = vi.fn<ProofRuns["versionTwo"]>();
    const recordDebt = vi
      .fn<RecordCommands["recordDebt"]>()
      .mockResolvedValue({ outcome: "failed", error: CONFIG_ABSENT });
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);
    const remove = vi.fn<RemovalEffects["remove"]>();
    apply.mockReturnValueOnce(createAllWritten(paths));

    await upgradeProof({
      ...repository,
      queries: {
        fileText: { read: () => CONFIG_READ, exists: vi.fn<FileTextPort["exists"]>() },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: recordsFolderPath(),
      },
      effects: { apply, remove, undo },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: { versionOne: async () => VERSION_ONE_PASSING, versionTwo },
      recordCommands: { ...repository.recordCommands, recordDebt },
      projectionFilesOf: async () => createRootProjectionFiles({ file: versionTwoProjection }),
      versionOneProjectionsOf: async () => createFoundProjections({ projection, teamConfig }),
    });

    const undone = undo.mock.calls;

    expect(undone).toEqual([[ROLLING_BACK], [NOTHING_TO_RESTORE]]);
  });

  it("names each directive, before the check's verdict, when version 2 reports a directive naming no check", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const paths = REMOVAL_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const { proofRequest } = createDirectiveUpgrade({
      clauses: { loops, testBody, layering },
      versionOne: { carveOutFile, record, folder, settings, projection },
      versionTwo: { settingsFile, recordsFolder, versionTwoProjection, teamConfig },
      paths,
    });

    const proof = upgradeProof(proofRequest);

    await expect(proof).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "directives-name-no-check",
        directives: [
          {
            kind: "names-no-check",
            ruleId: "hone/no-such-check",
            file: "src/a.ts",
            line: 3,
            text: "the text",
          },
        ],
        unrestored: [],
        removedByVersionOne: [],
      },
    });
  });

  it("undoes what it wrote, removing nothing, when version 2 reports a directive naming no check", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const paths = REMOVAL_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const { proofRequest, undo } = createDirectiveUpgrade({
      clauses: { loops, testBody, layering },
      versionOne: { carveOutFile, record, folder, settings, projection },
      versionTwo: { settingsFile, recordsFolder, versionTwoProjection, teamConfig },
      paths,
    });

    await upgradeProof(proofRequest);

    expect(undo.mock.calls).toEqual([[ROLLING_BACK], [NOTHING_TO_RESTORE]]);
  });

  it.each([
    {
      name: "the first version 1 file",
      createRemoval: (paths: {
        readonly carveOutFile: AbsolutePath;
        readonly versionOneRecordsFolder: AbsolutePath;
        readonly versionOneProjection: AbsolutePath;
      }): RemovalsApplied => ({
        outcome: "stopped",
        settled: [],
        stopped: {
          effect: { kind: "remove-file", path: paths.carveOutFile },
          outcome: "failed",
          detail: "EBUSY",
        },
      }),
      failure: {
        kind: "unremovable",
        path: CARVE_OUT_FILE,
        detail: "EBUSY",
        removed: { files: [], folders: [] },
      },
      remaining: [CARVE_OUT_FILE, VERSION_ONE_PROJECTION, VERSION_ONE_SETTINGS],
    },
    {
      name: "a version 1 file part way through",
      createRemoval: (paths: {
        readonly carveOutFile: AbsolutePath;
        readonly versionOneRecordsFolder: AbsolutePath;
        readonly versionOneProjection: AbsolutePath;
      }): RemovalsApplied => ({
        outcome: "stopped",
        settled: [
          { effect: { kind: "remove-file", path: paths.carveOutFile }, outcome: "applied" },
          {
            effect: { kind: "remove-directory-if-empty", path: paths.versionOneRecordsFolder },
            outcome: "applied",
          },
        ],
        stopped: {
          effect: { kind: "remove-file", path: paths.versionOneProjection },
          outcome: "failed",
          detail: "the removal threw",
        },
      }),
      failure: {
        kind: "unremovable",
        path: VERSION_ONE_PROJECTION,
        detail: "the removal threw",
        removed: { files: [CARVE_OUT_FILE], folders: [VERSION_ONE_RECORDS_FOLDER] },
      },
      remaining: [VERSION_ONE_PROJECTION, VERSION_ONE_SETTINGS],
    },
  ] as const)(
    "leaves the version 2 files in place, undoing nothing, and reports what it removed when it cannot remove $name",
    async ({ createRemoval, failure, remaining }) => {
      const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
      assert(addresses.outcome === "ok");
      const [loops, testBody, layering] = addresses.value;
      const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
      assert(oneFiles.outcome === "ok");
      const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
      const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
      assert(twoFiles.outcome === "ok");
      const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
      const files = { record, folder, settings, settingsFile, recordsFolder };
      const carveOut = createCarveOut({ loops, file: carveOutFile });
      const answered = createAnswered({ carveOut });
      const paths = REMOVAL_PATHS;
      assert(isEveryValue(paths, isAbsolutePath));
      const afterWriting = createAfterWriting({ loops });
      const undo = vi.fn<ProofEffects["undo"]>();

      const proof = upgradeProof({
        ...createVersionOneRepository({
          repoRoot: paths.repo,
          carveOut,
          testBody,
          layering,
          files,
        }),
        queries: {
          fileText: { read: () => CONFIG_READ, exists: vi.fn<FileTextPort["exists"]>() },
          entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
          path: recordsFolderPath(),
        },
        effects: {
          apply: vi
            .fn<ProofEffects["apply"]>()
            .mockReturnValueOnce(NOTHING_PATCHED)
            .mockReturnValueOnce(createAllWritten(paths)),
          remove: () => createRemoval(paths),
          undo,
        },
        oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
        runs: { versionOne: async () => VERSION_ONE_PASSING, versionTwo: async () => AFTER_RUN },
        projectionFilesOf: async () => createRootProjectionFiles({ file: versionTwoProjection }),
        versionOneProjectionsOf: async () => createFoundProjections({ projection, teamConfig }),
      });

      await expect(proof).resolves.toEqual({
        outcome: "failed",
        error: {
          kind: "removal-failed",
          failure,
          remaining,
          ...afterWriting,
        },
      });
      expect(undo).not.toHaveBeenCalled();
    },
  );

  it("upgrades a repository whose version 1 records sit in the single file at its root, removing no folder", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const paths = REMOVAL_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const single = createAbsoluteRoot("/repo/discipline-exceptions.json");
    assert(single.outcome === "ok");
    const recordFile = createRepoPath("discipline-exceptions.json");
    assert(recordFile.outcome === "ok");
    const carriedOver = createCarriedOver({ loops });
    const { proofRequest } = createSingleFileUpgrade({
      clauses: { loops, testBody, layering },
      versionOne: { carveOutFile, record, folder, settings, projection },
      versionTwo: { settingsFile, recordsFolder, versionTwoProjection, teamConfig },
      paths,
      single: single.value,
      recordFile: recordFile.value,
    });

    const proof = upgradeProof(proofRequest);

    await expect(proof).resolves.toEqual({
      outcome: "ok",
      value: {
        ...carriedOver,
        removed: {
          files: [single.value, paths.versionOneProjection, paths.versionOneSettings],
          folders: [],
        },
      },
    });
  });

  it("removes the version 1 files of a repository whose version 1 records sit in the single file at its root, with no folder", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const paths = REMOVAL_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const single = createAbsoluteRoot("/repo/discipline-exceptions.json");
    assert(single.outcome === "ok");
    const recordFile = createRepoPath("discipline-exceptions.json");
    assert(recordFile.outcome === "ok");
    const { proofRequest, remove } = createSingleFileUpgrade({
      clauses: { loops, testBody, layering },
      versionOne: { carveOutFile, record, folder, settings, projection },
      versionTwo: { settingsFile, recordsFolder, versionTwoProjection, teamConfig },
      paths,
      single: single.value,
      recordFile: recordFile.value,
    });

    await upgradeProof(proofRequest);

    expect(remove.mock.calls[0]).toEqual([
      {
        effects: [
          { kind: "remove-file", path: single.value },
          { kind: "remove-file", path: paths.versionOneProjection },
          { kind: "remove-file", path: paths.versionOneSettings },
        ],
      },
    ]);
  });

  it("refuses a version 1 records file outside its records folder", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const files = { record, folder, settings, settingsFile, recordsFolder };
    const carveOut = createCarveOut({ loops, file: carveOutFile });
    const answered = createAnswered({ carveOut });
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const outsideFile = createRepoPath("tools/x.json");
    assert(outsideFile.outcome === "ok");
    const repository = createVersionOneRepository({
      repoRoot: repo.value,
      carveOut,
      testBody,
      layering,
      files,
    });
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);
    const remove = vi.fn<RemovalEffects["remove"]>();

    const proof = upgradeProof({
      ...repository,
      versionOneFiles: { ...repository.versionOneFiles, recordsFiles: [outsideFile.value] },
      queries: {
        fileText: { read: () => CONFIG_READ, exists: vi.fn<FileTextPort["exists"]>() },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: outsideRecordsFolderPath(),
      },
      effects: { apply, remove, undo: vi.fn<ProofEffects["undo"]>().mockReturnValue([]) },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
      projectionFilesOf: async () => createRootProjectionFiles({ file: versionTwoProjection }),
      versionOneProjectionsOf: async () => createFoundProjections({ projection, teamConfig }),
    });

    await expect(proof).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "removal-refused",
        failure: {
          kind: "records-file-outside-root",
          path: "/repo/tools/x.json",
          root: "/repo/discipline-exceptions",
        },
        unrestored: [],
        removedByVersionOne: [],
      },
    });
  });

  it("applies nothing before it refuses a version 1 records file outside its records folder", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const files = { record, folder, settings, settingsFile, recordsFolder };
    const carveOut = createCarveOut({ loops, file: carveOutFile });
    const answered = createAnswered({ carveOut });
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const outsideFile = createRepoPath("tools/x.json");
    assert(outsideFile.outcome === "ok");
    const repository = createVersionOneRepository({
      repoRoot: repo.value,
      carveOut,
      testBody,
      layering,
      files,
    });
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);
    const remove = vi.fn<RemovalEffects["remove"]>();

    await upgradeProof({
      ...repository,
      versionOneFiles: { ...repository.versionOneFiles, recordsFiles: [outsideFile.value] },
      queries: {
        fileText: { read: () => CONFIG_READ, exists: vi.fn<FileTextPort["exists"]>() },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: outsideRecordsFolderPath(),
      },
      effects: { apply, remove, undo: vi.fn<ProofEffects["undo"]>().mockReturnValue([]) },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
      projectionFilesOf: async () => createRootProjectionFiles({ file: versionTwoProjection }),
      versionOneProjectionsOf: async () => createFoundProjections({ projection, teamConfig }),
    });

    const applied = apply.mock.calls;

    expect(applied).toEqual([[PATCHING_NOTHING]]);
  });

  it("undoes what it wrote, and names what it could not restore, when the version 2 run rejects", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const files = { record, folder, settings, settingsFile, recordsFolder };
    const carveOut = createCarveOut({ loops, file: carveOutFile });
    const paths = WRITTEN_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const detail = { kind: "undo-failed", detail: "EBUSY" } as const;
    const unrestored = [{ written: "file-created", path: paths.debtPath, detail }] as const;
    const undo = vi
      .fn<ProofEffects["undo"]>()
      .mockReturnValueOnce(unrestored)
      .mockReturnValueOnce([]);

    const proof = upgradeProof({
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering, files }),
      queries: {
        fileText: { read: () => CONFIG_READ, exists: vi.fn<FileTextPort["exists"]>() },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: recordsFolderPath(),
      },
      effects: {
        apply: vi
          .fn<ProofEffects["apply"]>()
          .mockReturnValueOnce(NOTHING_PATCHED)
          .mockReturnValueOnce(createAllWritten(paths)),
        remove: vi.fn<RemovalEffects["remove"]>(),
        undo,
      },
      oracle: { answer: async () => createAnswered({ carveOut }) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: () => Promise.reject(new Error("the runner threw")),
      },
      projectionFilesOf: async () => createRootProjectionFiles({ file: versionTwoProjection }),
      versionOneProjectionsOf: async () => createFoundProjections({ projection, teamConfig }),
    });

    await expect(proof).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "version-two-run-failed",
        failure: { kind: "run-failed", detail: "the runner threw" },
        unrestored,
        removedByVersionOne: [],
      },
    });
    expect(undo.mock.calls).toEqual([[ROLLING_BACK], [NOTHING_TO_RESTORE]]);
  });

  it.each([
    {
      name: "the team config is refused and version 1 changed nothing",
      createReading: ({
        versionOneProjection,
      }: {
        readonly versionOneProjection: RepoPath;
      }): VersionOneProjectionsReading => ({
        written: [],
        removed: [],
        outcome: {
          outcome: "failed",
          error: {
            kind: "team-config-refused",
            refusal: { kind: "no-file-imports-projection", projection: versionOneProjection },
          },
        },
      }),
      error: {
        kind: "plan-refused",
        refusal: {
          kind: "team-config-refused",
          refusal: { kind: "no-file-imports-projection", projection: "disciplines.eslint.mjs" },
        },
        unrestored: [],
        removedByVersionOne: [],
      },
    },
    {
      name: "the team config is refused after version 1 removed a slice",
      createReading: ({
        orphan,
        versionOneProjection,
      }: {
        readonly orphan: RepoPath;
        readonly versionOneProjection: RepoPath;
      }): VersionOneProjectionsReading => ({
        written: [],
        removed: [orphan],
        outcome: {
          outcome: "failed",
          error: {
            kind: "team-config-refused",
            refusal: { kind: "no-file-imports-projection", projection: versionOneProjection },
          },
        },
      }),
      error: {
        kind: "plan-refused",
        refusal: {
          kind: "team-config-refused",
          refusal: { kind: "no-file-imports-projection", projection: "disciplines.eslint.mjs" },
        },
        unrestored: [],
        removedByVersionOne: ["old/disciplines.eslint.mjs"],
      },
    },
    {
      name: "version 1 left a slice in place",
      createReading: ({
        orphan,
        stale,
      }: {
        readonly orphan: RepoPath;
        readonly stale: RepoPath;
      }): VersionOneProjectionsReading => ({
        written: [],
        removed: [orphan],
        outcome: { outcome: "failed", error: { kind: "slice-left-in-place", files: [stale] } },
      }),
      error: {
        kind: "plan-refused",
        refusal: { kind: "slice-left-in-place", files: ["stale/disciplines.eslint.mjs"] },
        unrestored: [],
        removedByVersionOne: ["old/disciplines.eslint.mjs"],
      },
    },
    {
      name: "version 1's project fails",
      createReading: (): VersionOneProjectionsReading => ({
        written: [],
        removed: [],
        outcome: {
          outcome: "failed",
          error: {
            kind: "project-failed",
            failure: { kind: "unexpected-error", detail: "disk full" },
          },
        },
      }),
      error: {
        kind: "version-one-project-failed",
        failure: { kind: "unexpected-error", detail: "disk full" },
        unrestored: [],
        removedByVersionOne: [],
      },
    },
  ] as const)(
    "refuses, writing nothing and naming any slice version 1 removed, when $name",
    async ({ createReading, error }) => {
      const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
      assert(addresses.outcome === "ok");
      const [loops, testBody, layering] = addresses.value;
      const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
      assert(oneFiles.outcome === "ok");
      const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
      const twoFiles = everyOk({
        entries: ["hone.config.json", "hone-records", "hone.eslint.mjs"] as const,
        resolve: createRepoPath,
      });
      assert(twoFiles.outcome === "ok");
      const [settingsFile, recordsFolder, versionTwoProjection] = twoFiles.value;
      const files = { record, folder, settings, settingsFile, recordsFolder };
      const slices = everyOk({
        entries: ["old/disciplines.eslint.mjs", "stale/disciplines.eslint.mjs"] as const,
        resolve: createRepoPath,
      });
      assert(slices.outcome === "ok");
      const [orphan, stale] = slices.value;
      const reading = createReading({ orphan, stale, versionOneProjection: projection });
      const carveOut = createCarveOut({ loops, file: carveOutFile });
      const answered = createAnswered({ carveOut });
      const repo = createAbsoluteRoot(REPO);
      assert(repo.outcome === "ok");
      const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);
      const remove = vi.fn<RemovalEffects["remove"]>();

      const proof = upgradeProof({
        ...createVersionOneRepository({
          repoRoot: repo.value,
          carveOut,
          testBody,
          layering,
          files,
        }),
        queries: {
          fileText: {
            read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
            exists: vi.fn<FileTextPort["exists"]>(),
          },
          entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
          path: sliceFirstPath(),
        },
        effects: { apply, remove, undo: vi.fn<ProofEffects["undo"]>().mockReturnValue([]) },
        oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
        runs: {
          versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
          versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
        },
        projectionFilesOf: vi
          .fn<ProjectionFilesOf>()
          .mockResolvedValue(createRootProjectionFiles({ file: versionTwoProjection })),
        versionOneProjectionsOf: vi.fn<VersionOneProjectionsOf>().mockResolvedValue(reading),
      });

      await expect(proof).resolves.toEqual({ outcome: "failed", error });
      expect([apply.mock.calls, remove.mock.calls]).toEqual([[[PATCHING_NOTHING]], []]);
    },
  );

  it("names the slice version 1 removed when that slice cannot be placed in the repository", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const files = { record, folder, settings, settingsFile, recordsFolder };
    const found = createFoundProjections({ projection, teamConfig });
    const orphan = createRepoPath("old/disciplines.eslint.mjs");
    assert(orphan.outcome === "ok");
    const carveOut = createCarveOut({ loops, file: carveOutFile });
    const answered = createAnswered({ carveOut });
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");

    const proof = upgradeProof({
      ...createVersionOneRepository({ repoRoot: repo.value, carveOut, testBody, layering, files }),
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: {
          join: vi.fn<PathPort["join"]>().mockReturnValue("not-absolute"),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      effects: {
        apply: vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED),
        remove: vi.fn<RemovalEffects["remove"]>(),
        undo: vi.fn<ProofEffects["undo"]>().mockReturnValue([]),
      },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
      projectionFilesOf: vi
        .fn<ProjectionFilesOf>()
        .mockResolvedValue(createRootProjectionFiles({ file: versionTwoProjection })),
      versionOneProjectionsOf: async () => ({ ...found, removed: [orphan.value] }),
    });

    await expect(proof).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "unplaceable-path",
        file: "old/disciplines.eslint.mjs",
        unrestored: [],
        removedByVersionOne: ["old/disciplines.eslint.mjs"],
      },
    });
  });

  it("refuses a version 2 projection no version 1 projection stands behind, naming the slice version 1 removed to restore", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const files = { record, folder, settings, settingsFile, recordsFolder };
    const found = createFoundProjections({ projection, teamConfig });
    const orphan = createRepoPath("old/disciplines.eslint.mjs");
    assert(orphan.outcome === "ok");
    const slice = createRepoPath("packages/a/hone.eslint.mjs");
    assert(slice.outcome === "ok");
    const rootFile = {
      file: versionTwoProjection,
      text: "projection text",
      kind: "write",
    } as const;
    const sliceFile = { file: slice.value, text: "slice text", kind: "write" } as const;
    const carveOut = createCarveOut({ loops, file: carveOutFile });
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const remove = vi.fn<RemovalEffects["remove"]>();
    const unpaired = { file: slice.value, folder: "packages/a" };

    const proof = upgradeProof({
      ...createVersionOneRepository({ repoRoot: repo.value, carveOut, testBody, layering, files }),
      queries: {
        fileText: { read: () => CONFIG_READ, exists: vi.fn<FileTextPort["exists"]>() },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: sliceFirstPath(),
      },
      effects: { apply: () => NOTHING_PATCHED, remove, undo: () => [] },
      oracle: { answer: async () => createAnswered({ carveOut }) },
      runs: { versionOne: async () => VERSION_ONE_PASSING, versionTwo: async () => AFTER_RUN },
      projectionFilesOf: async () => ({
        outcome: "ok",
        value: { entries: [rootFile, sliceFile], projections: [rootFile, sliceFile] },
      }),
      versionOneProjectionsOf: async () => ({ ...found, removed: [orphan.value] }),
    });

    await expect(proof).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "plan-refused",
        refusal: {
          kind: "projections-unpaired",
          refusal: { kind: "version-two-projection-unpaired", ...unpaired },
        },
        unrestored: [],
        removedByVersionOne: ["old/disciplines.eslint.mjs"],
      },
    });
  });

  it("names the slice version 1 removed to restore when a file it would write already exists", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const files = { record, folder, settings, settingsFile, recordsFolder };
    const found = createFoundProjections({ projection, teamConfig });
    const orphan = createRepoPath("old/disciplines.eslint.mjs");
    assert(orphan.outcome === "ok");
    const carveOut = createCarveOut({ loops, file: carveOutFile });
    const answered = createAnswered({ carveOut });
    const roots = { repo: REPO, settingsPath: SETTINGS_PATH } as const;
    assert(isEveryValue(roots, isAbsolutePath));
    const { repo, settingsPath } = roots;

    const proof = upgradeProof({
      ...createVersionOneRepository({ repoRoot: repo, carveOut, testBody, layering, files }),
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfExistingFirstFile() },
        path: sliceFirstPath(),
      },
      effects: {
        apply: vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED),
        remove: vi.fn<RemovalEffects["remove"]>(),
        undo: vi.fn<ProofEffects["undo"]>().mockReturnValue([]),
      },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
      projectionFilesOf: vi
        .fn<ProjectionFilesOf>()
        .mockResolvedValue(createRootProjectionFiles({ file: versionTwoProjection })),
      versionOneProjectionsOf: async () => ({ ...found, removed: [orphan.value] }),
    });

    await expect(proof).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "write-refused",
        failure: { kind: "path-already-exists", path: settingsPath },
        unrestored: [],
        removedByVersionOne: ["old/disciplines.eslint.mjs"],
      },
    });
  });

  it("names the slice version 1 removed to restore, with what it rolled back, when the version 2 run fails", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const files = { record, folder, settings, settingsFile, recordsFolder };
    const found = createFoundProjections({ projection, teamConfig });
    const orphan = createRepoPath("old/disciplines.eslint.mjs");
    assert(orphan.outcome === "ok");
    const carveOut = createCarveOut({ loops, file: carveOutFile });
    const answered = createAnswered({ carveOut });
    const paths = WRITTEN_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));

    const proof = upgradeProof({
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering, files }),
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: sliceFirstPath(),
      },
      effects: {
        apply: vi
          .fn<ProofEffects["apply"]>()
          .mockReturnValueOnce(NOTHING_PATCHED)
          .mockReturnValueOnce(createAllWritten(paths)),
        remove: vi.fn<RemovalEffects["remove"]>(),
        undo: vi.fn<ProofEffects["undo"]>().mockReturnValue([]),
      },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue({
          outcome: "failed",
          error: { kind: "run-failed", detail: "config unreadable" },
        }),
      },
      projectionFilesOf: async () => createRootProjectionFiles({ file: versionTwoProjection }),
      versionOneProjectionsOf: async () => ({ ...found, removed: [orphan.value] }),
    });

    await expect(proof).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "version-two-run-failed",
        failure: { kind: "run-failed", detail: "config unreadable" },
        unrestored: [],
        removedByVersionOne: ["old/disciplines.eslint.mjs"],
      },
    });
  });

  it("lists the slice version 1 removed among the version 1 files removed, first", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const files = { record, folder, settings, settingsFile, recordsFolder };
    const found = createFoundProjections({ projection, teamConfig });
    const orphan = createRepoPath("old/disciplines.eslint.mjs");
    assert(orphan.outcome === "ok");
    const carveOut = createCarveOut({ loops, file: carveOutFile });
    const answered = createAnswered({ carveOut });
    const carriedOver = createCarriedOver({ loops });
    const paths = REMOVAL_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));

    const proof = upgradeProof({
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering, files }),
      queries: {
        fileText: { read: () => CONFIG_READ, exists: vi.fn<FileTextPort["exists"]>() },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: sliceFirstPath(),
      },
      effects: {
        apply: vi
          .fn<ProofEffects["apply"]>()
          .mockReturnValueOnce(NOTHING_PATCHED)
          .mockReturnValueOnce(createAllWritten(paths)),
        remove: () => createVersionOneRemoved(paths),
        undo: vi.fn<ProofEffects["undo"]>(),
      },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: { versionOne: async () => VERSION_ONE_PASSING, versionTwo: async () => AFTER_RUN },
      projectionFilesOf: async () => createRootProjectionFiles({ file: versionTwoProjection }),
      versionOneProjectionsOf: async () => ({ ...found, removed: [orphan.value] }),
    });

    await expect(proof).resolves.toEqual({
      outcome: "ok",
      value: {
        ...carriedOver,
        removed: {
          files: [
            "/repo/old/disciplines.eslint.mjs",
            paths.carveOutFile,
            paths.versionOneProjection,
            paths.versionOneSettings,
          ],
          folders: [paths.versionOneRecordsFolder],
        },
      },
    });
  });

  it("removes the declaration file beside a slice projection version 1's own project removed", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const oneFiles = everyOk({ entries: VERSION_ONE_FILES, resolve: createRepoPath });
    assert(oneFiles.outcome === "ok");
    const [carveOutFile, record, folder, settings, projection] = oneFiles.value;
    const twoFiles = everyOk({ entries: VERSION_TWO_FILES, resolve: createRepoPath });
    assert(twoFiles.outcome === "ok");
    const [settingsFile, recordsFolder, versionTwoProjection, teamConfig] = twoFiles.value;
    const files = { record, folder, settings, settingsFile, recordsFolder };
    const found = createFoundProjections({ projection, teamConfig });
    const orphan = createRepoPath("old/disciplines.eslint.mjs");
    assert(orphan.outcome === "ok");
    const carveOut = createCarveOut({ loops, file: carveOutFile });
    const paths = REMOVAL_PATHS;
    assert(isEveryValue(paths, isAbsolutePath));
    const exists = vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("present");
    const orphanRoot = createAbsoluteRoot("/repo/old/disciplines.eslint.d.mts");
    assert(orphanRoot.outcome === "ok");
    const sliceDeclaration = orphanRoot.value;
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(NOTHING_PATCHED)
      .mockReturnValueOnce(createAllWritten(paths));
    const remove = vi
      .fn<RemovalEffects["remove"]>()
      .mockReturnValueOnce(createVersionOneRemoved(paths));

    await upgradeProof({
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering, files }),
      queries: {
        fileText: { read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ), exists },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: sliceFirstPath(),
      },
      effects: { apply, remove, undo: vi.fn<ProofEffects["undo"]>() },
      oracle: { answer: async () => createAnswered({ carveOut }) },
      runs: { versionOne: async () => VERSION_ONE_PASSING, versionTwo: async () => AFTER_RUN },
      projectionFilesOf: async () => createRootProjectionFiles({ file: versionTwoProjection }),
      versionOneProjectionsOf: async () => ({ ...found, removed: [orphan.value] }),
    });

    expect([exists.mock.calls, remove.mock.calls[0]]).toEqual([
      [[{ path: "/repo/disciplines.eslint.d.mts" }], [{ path: sliceDeclaration }]],
      [
        {
          effects: [
            { kind: "remove-file", path: paths.carveOutFile },
            { kind: "remove-directory-if-empty", path: paths.versionOneRecordsFolder },
            { kind: "remove-file", path: paths.versionOneProjection },
            { kind: "remove-file", path: sliceDeclaration },
            { kind: "remove-file", path: paths.versionOneSettings },
          ],
        },
      ],
    ]);
  });
});
