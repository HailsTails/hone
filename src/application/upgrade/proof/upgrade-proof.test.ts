import { assert, describe, expect, it, vi } from "vitest";

import type { CheckFinding } from "../../../domain/finding/governance.ts";
import type {
  Check,
  Engine,
  Principle,
  RecordKind,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import { createFindingCounts } from "../../../domain/records/answering/finding-counts.ts";
import type { PrunableDebt } from "../../../domain/records/debt/prunable-debt.ts";
import type { HeadRecord } from "../../../domain/records/upgrade/head-records.ts";
import type { CheckReport } from "../../../domain/report/check-report.ts";
import type { RunReport } from "../../../domain/report/run-report.ts";
import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { clauseIdOf } from "../../../domain/rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../../domain/rule-set/discipline-id-of.ts";
import type { RuleSetCatalogue } from "../../../domain/settings/check-choices.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { ConsumerSelectionFile } from "../../../domain/settings/selection/selection-file.ts";
import type { EntryKindPort } from "../../ports/file-system/entry-kind-port.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { PathPort, RelativeLocation } from "../../ports/host/path-port.ts";
import type { SettingsFileFormat } from "../../ports/settings/settings-file-format.ts";
import type { EffectsApplied, ProofEffects } from "../../ports/upgrade/proof-effect.ts";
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

const DISCIPLINES_ESLINT_MJS = "disciplines.eslint.mjs";

const ESLINT_CONFIG_MJS = "eslint.config.mjs";

const HONE_ESLINT_MJS = "hone.eslint.mjs";

const A_HONE_ESLINT_MJS = "packages/a/hone.eslint.mjs";

const DISCIPLINE_EXCEPTIONS_JSON = "discipline-exceptions.json";

const DISCIPLINES_JSON = "disciplines.json";

const HONE_CONFIG_JSON = "hone.config.json";

const LOOP_KEYWORD_JSON = "hone-records/debt/loop-keyword.json";

const GONE_TS = "src/gone.ts";

const CD_15_JSON = "discipline-exceptions/cd-15.json";

const DISCIPLINE_EXCEPTIONS = "discipline-exceptions";

const HONE_ESLINT_TS = "hone.eslint.ts";

const DISCIPLINE_JSON = "acme/rules/ACME-1/discipline.json";

const ACME_1 = "acme/rules/ACME-1";

const HONE_RECORDS = "hone-records";

const STALE_DISCIPLINES_ESLINT_MJS = "stale/disciplines.eslint.mjs";

const AUDIT = "walker" as const;

const NO_HIDDEN_EFFECTS: Principle = { name: "no-hidden-effects", title: "No hidden effects" };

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

const LOOPS_CLAUSE = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-15"),
  clause: clauseIdOf("loops"),
};

const TEST_BODY_CLAUSE = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-27"),
  clause: clauseIdOf("test-body-logic"),
};

const LAYERING_CLAUSE = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-13"),
  clause: clauseIdOf("layering"),
};

const LOOP_KEYWORD_LOOPS: Check = {
  name: "loops",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/loops.md",
  clause: LOOPS_CLAUSE,
  engines: [WALKER, ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
};

const LOOP_KEYWORD_TEST_BODY: Check = {
  name: "test-body",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/test-body.md",
  clause: TEST_BODY_CLAUSE,
  engines: [WALKER],
  forms: ["a-for-loop"],
  findingSpecifics: [],
};

const REBINDING_TEST_BODY: Check = {
  name: "test-body",
  symptom: REBINDING,
  page: "rebinding/test-body.md",
  clause: TEST_BODY_CLAUSE,
  engines: [WALKER],
  forms: ["a-let"],
  findingSpecifics: [],
};

const SETTINGS_CATALOGUE: SymptomCatalogue = {
  principles: [NO_HIDDEN_EFFECTS],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [AUTHORISED_LOCATION_KIND, DEBT_KIND],
  symptoms: [LOOP_KEYWORD, REBINDING],
  clauses: [
    { clause: LOOPS_CLAUSE, sight: { kind: "one-symptom", symptom: LOOP_KEYWORD } },
    {
      clause: TEST_BODY_CLAUSE,
      sight: {
        kind: "symptom-by-form",
        forms: [
          { form: "a-for-loop", symptom: LOOP_KEYWORD },
          { form: "a-let", symptom: REBINDING },
        ],
      },
    },
    { clause: LAYERING_CLAUSE, sight: { kind: "one-symptom", symptom: REBINDING } },
  ],
  checks: [LOOP_KEYWORD_LOOPS, LOOP_KEYWORD_TEST_BODY, REBINDING_TEST_BODY],
  namedBans: [],
};

const CATALOGUES: readonly RuleSetCatalogue[] = [
  { ruleSet: TOOL_RULE_SET, catalogue: { ...SETTINGS_CATALOGUE, checks: [LOOP_KEYWORD_LOOPS] } },
];

const SRC_A = "src/a.ts";

const REPO = absoluteRootOf("/repo");

const SELECTION: ConsumerSelectionFile = {
  version: 1,
  ruleSets: [],
  clauses: [[LOOPS_CLAUSE, { state: "run", mechanism: AUDIT }]],
  exclude: [],
  eslintConfigRoots: [],
  fileExceptionWhyChains: "required",
  reportOutput: "full",
  assessment: { forfeiture: "this-run" },
  clauseSettings: [],
  checkEditions: "pinned",
};

const ORIGINAL_CONFIG =
  'import disciplines from "./disciplines.eslint.mjs";\nexport default [...disciplines];\n';

const ORPHAN = "old/disciplines.eslint.mjs";

const EMPTY_AFTER: RunReport = {
  judged: "touched-debt",
  excluded: [],
  "not-adopted": [],
  "not-run": [],
  editions: [],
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

const SETTINGS_FORMAT: Pick<SettingsFileFormat, "textOf"> = {
  textOf: () => "the settings format's text",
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

const SLICE_PROJECTION_FILE = {
  file: A_HONE_ESLINT_MJS,
  text: "slice text",
};

const createSingleFileLayout = (paths: {
  readonly disciplineExceptionsJson: RepoPath;
  readonly disciplinesJson: RepoPath;
}) => {
  const singleFileLayout: UpgradeProofRequest["versionOneFiles"] = {
    recordsFiles: [paths.disciplineExceptionsJson],
    recordsFolders: [],
    recordsRoot: { kind: "repository" },
    settings: paths.disciplinesJson,
  };
  return singleFileLayout;
};

const SETTINGS_PATH = absoluteRootOf("/repo/hone.config.json");

const DEBT_PATH = absoluteRootOf("/repo/hone-records/debt/loop-keyword.json");

const PROJECTION_PATH = absoluteRootOf("/repo/hone.eslint.mjs");

const CONFIG_PATH = absoluteRootOf("/repo/eslint.config.mjs");

const RECORDS_FOLDER = absoluteRootOf("/repo/hone-records");

const DEBT_FOLDER = absoluteRootOf("/repo/hone-records/debt");

const CARVE_OUT_FILE = absoluteRootOf("/repo/discipline-exceptions/cd-15.json");

const VERSION_ONE_RECORDS_FOLDER = absoluteRootOf("/repo/discipline-exceptions");

const VERSION_ONE_PROJECTION = absoluteRootOf("/repo/disciplines.eslint.mjs");

const VERSION_ONE_SETTINGS = absoluteRootOf("/repo/disciplines.json");

const REWRITTEN_CONFIG =
  'import disciplines from "./hone.eslint.mjs";\nexport default [...disciplines];\n';

const CONFIG_READ = { outcome: "ok", value: ORIGINAL_CONFIG } as const;

const VERSION_ONE_PASSING = {
  outcome: "ok",
  value: {
    excluded: [],
    notAdopted: [],
    notRun: [],
    editions: [],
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

const createPrunedDebt = (paths: {
  readonly loopKeywordJson: RepoPath;
  readonly goneTs: RepoPath;
}) => {
  const prunedDebt: PrunableDebt = {
    place: { file: paths.loopKeywordJson, index: 0 },
    debt: {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "one-check", check: LOOP_KEYWORD_LOOPS },
      file: paths.goneTs,
      holding: { held: "stated" },
    },
    reason: "file-gone",
  };
  return prunedDebt;
};

const UPGRADE_FILES = [
  SRC_A,
  DISCIPLINES_ESLINT_MJS,
  ESLINT_CONFIG_MJS,
  HONE_ESLINT_MJS,
  CD_15_JSON,
  DISCIPLINES_JSON,
  DISCIPLINE_EXCEPTIONS,
  HONE_CONFIG_JSON,
  LOOP_KEYWORD_JSON,
  GONE_TS,
  DISCIPLINE_EXCEPTIONS_JSON,
  A_HONE_ESLINT_MJS,
  ORPHAN,
  HONE_ESLINT_TS,
  DISCIPLINE_JSON,
  ACME_1,
  HONE_RECORDS,
] as const;

const createUpgradePaths = (paths: readonly RepoPath[]) => {
  const [
    srcA,
    disciplinesEslintMjs,
    eslintConfigMjs,
    honeEslintMjs,
    cd15Json,
    disciplinesJson,
    disciplineExceptions,
    honeConfigJson,
    loopKeywordJson,
    goneTs,
    disciplineExceptionsJson,
    aHoneEslintMjs,
    orphan,
    honeEslintTs,
    disciplineJson,
    acme1,
    recordsFolder,
  ] = paths;
  return {
    srcA,
    disciplinesEslintMjs,
    eslintConfigMjs,
    honeEslintMjs,
    cd15Json,
    disciplinesJson,
    disciplineExceptions,
    honeConfigJson,
    loopKeywordJson,
    goneTs,
    disciplineExceptionsJson,
    aHoneEslintMjs,
    orphan,
    honeEslintTs,
    disciplineJson,
    acme1,
    recordsFolder,
  };
};

const createCarriedRecord = (paths: { readonly srcA: RepoPath }) => {
  const carveOut: FileCarveOutRecord = {
    kind: "file-carve-out",
    clause: LOOPS_CLAUSE,
    mechanism: AUDIT,
    file: paths.srcA,
    reason: "legacy loop",
  };
  const carveOutHead: HeadRecord = {
    kind: "file-carve-out",
    record: carveOut,
    entry: {
      kind: "file-carve-out",
      clause: "CD-15#loops",
      file: "src/a.ts",
      reason: "legacy loop",
    },
  };
  const reading: VersionOneReading = { selection: SELECTION, heads: [carveOutHead] };
  const answered: Awaited<ReturnType<RecordAnswerOracle["answer"]>> = {
    outcome: "ok",
    value: [
      {
        kind: "file-carve-out",
        record: carveOut,
        answer: { credit: "findings", checks: [LOOP_KEYWORD_LOOPS] },
      },
    ],
  };
  const namedLoopFinding: CheckFinding = {
    ruleSet: TOOL_RULE_SET,
    file: paths.srcA,
    anchor: { line: 3, column: 1 },
    snippet: "the loop line",
    mechanism: AUDIT,
    check: "loop-keyword#loops",
  };
  return { carveOut, carveOutHead, reading, answered, namedLoopFinding };
};

const createRootProjections = (paths: {
  readonly disciplinesEslintMjs: RepoPath;
  readonly eslintConfigMjs: RepoPath;
  readonly honeEslintMjs: RepoPath;
}) => {
  const rootProjection: VersionOneProjection = {
    projection: paths.disciplinesEslintMjs,
    teamConfigs: [{ file: paths.eslintConfigMjs, text: ORIGINAL_CONFIG }],
  };
  const foundProjections: VersionOneProjectionsReading = {
    written: [],
    removed: [],
    outcome: { outcome: "ok", value: [rootProjection] },
  };
  const rootProjectionFile = { file: paths.honeEslintMjs, text: "projection text" };
  const rootProjectionFiles: Awaited<ReturnType<ProjectionFilesOf>> = {
    outcome: "ok",
    value: {
      entries: [{ ...rootProjectionFile, kind: "write" }],
      projections: [rootProjectionFile],
    },
  };
  const noImporter = {
    kind: "no-file-imports-projection",
    projection: paths.disciplinesEslintMjs,
  } as const;
  return { rootProjection, foundProjections, rootProjectionFile, rootProjectionFiles, noImporter };
};

const createRecordCommands = () => {
  const recordCommands: RecordCommands = {
    project: vi
      .fn<RecordCommands["project"]>()
      .mockResolvedValue({ outcome: "ok", value: NOTHING_CHANGED }),
    removeCarried: vi
      .fn<RecordCommands["removeCarried"]>()
      .mockResolvedValue({ outcome: "ok", value: { changes: NOTHING_CHANGED, done: [] } }),
    recordDebt: vi.fn<RecordCommands["recordDebt"]>().mockResolvedValue({
      outcome: "ok",
      value: { changes: NOTHING_CHANGED, done: { outcomes: [], recounted: [] } },
    }),
    pruneDebt: vi.fn<RecordCommands["pruneDebt"]>().mockResolvedValue({
      outcome: "ok",
      value: {
        changes: NOTHING_CHANGED,
        done: { debts: { removed: [], recounted: [] }, records: [], excludes: [] },
      },
    }),
  };
  return recordCommands;
};

const createUpgrade = (files: readonly RepoPath[]) => {
  const paths = createUpgradePaths(files);
  const carried = createCarriedRecord(paths);
  const projections = createRootProjections(paths);
  const versionOneRepository: Pick<
    UpgradeProofRequest,
    | "reading"
    | "versionOneFiles"
    | "catalogues"
    | "repoRoot"
    | "trackedPaths"
    | "settingsFormat"
    | "settingsFile"
    | "recordsFolder"
    | "ruleSetLayout"
    | "recordCommands"
    | "mapVersionOneImports"
    | "oracle"
    | "projectionFilesOf"
    | "versionOneProjectionsOf"
  > = {
    reading: carried.reading,
    oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(carried.answered) },
    projectionFilesOf: vi
      .fn<ProjectionFilesOf>()
      .mockResolvedValue(projections.rootProjectionFiles),
    versionOneProjectionsOf: vi
      .fn<VersionOneProjectionsOf>()
      .mockResolvedValue(projections.foundProjections),
    versionOneFiles: {
      recordsFiles: [paths.cd15Json],
      recordsFolders: [],
      recordsRoot: { kind: "folder", folder: paths.disciplineExceptions },
      settings: paths.disciplinesJson,
    },
    catalogues: CATALOGUES,
    repoRoot: REPO,
    trackedPaths: [],
    mapVersionOneImports: vi.fn<VersionOneImportsMapping>(),
    settingsFormat: SETTINGS_FORMAT,
    settingsFile: paths.honeConfigJson,
    recordsFolder: paths.recordsFolder,
    ruleSetLayout: { removed: [], folders: [] },
    recordCommands: createRecordCommands(),
  };
  return { paths, ...carried, ...projections, versionOneRepository };
};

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

const ALL_WRITTEN: EffectsApplied = {
  outcome: "all-applied",
  settled: [
    { effect: { kind: "create-directory", path: RECORDS_FOLDER }, outcome: "applied" },
    { effect: { kind: "create-directory", path: DEBT_FOLDER }, outcome: "applied" },
    {
      effect: { kind: "create-file", path: SETTINGS_PATH, text: "the settings format's text" },
      outcome: "applied",
    },
    { effect: { kind: "create-file", path: DEBT_PATH, text: "debt records" }, outcome: "applied" },
    {
      effect: { kind: "create-file", path: PROJECTION_PATH, text: "projection text" },
      outcome: "applied",
    },
    {
      effect: {
        kind: "replace-file",
        path: CONFIG_PATH,
        text: REWRITTEN_CONFIG,
        original: ORIGINAL_CONFIG,
      },
      outcome: "applied",
    },
  ],
};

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

const CREATED_SLICE = absoluteRootOf("/repo/packages/a/disciplines.eslint.mjs");

const NOTHING_TO_RESTORE = { writes: [] };

const REMOVING_VERSION_ONE = {
  effects: [
    { kind: "remove-file", path: CARVE_OUT_FILE },
    { kind: "remove-directory-if-empty", path: VERSION_ONE_RECORDS_FOLDER },
    { kind: "remove-file", path: VERSION_ONE_PROJECTION },
    { kind: "remove-file", path: VERSION_ONE_SETTINGS },
  ],
};

const VERSION_ONE_REMOVED: EffectsApplied = {
  outcome: "all-applied",
  settled: [
    { effect: { kind: "remove-file", path: CARVE_OUT_FILE }, outcome: "applied" },
    {
      effect: { kind: "remove-directory-if-empty", path: VERSION_ONE_RECORDS_FOLDER },
      outcome: "applied",
    },
    { effect: { kind: "remove-file", path: VERSION_ONE_PROJECTION }, outcome: "applied" },
    { effect: { kind: "remove-file", path: VERSION_ONE_SETTINGS }, outcome: "applied" },
  ],
};

const createCarriedOver = (paths: {
  readonly srcA: RepoPath;
  readonly honeConfigJson: RepoPath;
  readonly loopKeywordJson: RepoPath;
  readonly honeEslintMjs: RepoPath;
}) => {
  const debtLine = {
    recordKind: "file-carve-out",
    clause: LOOPS_CLAUSE,
    file: paths.srcA,
    newKind: "debt",
    check: LOOP_KEYWORD_LOOPS,
    holding: "stated",
  } as const;
  const writtenFiles = [paths.honeConfigJson, paths.loopKeywordJson, paths.honeEslintMjs];
  const carriedOver = {
    written: writtenFiles,
    replaced: ["eslint.config.mjs"],
    removed: {
      files: [CARVE_OUT_FILE, VERSION_ONE_PROJECTION, VERSION_ONE_SETTINGS],
      folders: [VERSION_ONE_RECORDS_FOLDER],
    },
    records: [debtLine],
    commandsDone: {
      removedCarried: [],
      recordedDebt: [],
      prunedDebt: [],
      prunedRecords: [],
      recountedDebt: [],
      projected: [],
    },
  };
  return { debtLine, writtenFiles, carriedOver };
};

describe("upgradeProof", () => {
  it("writes the version 2 files, runs the record commands over them, finds version 2's check passes over what it wrote and removes the version 1 files", async () => {
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const upgrade = createUpgrade(built.value);
    const carriedOver = createCarriedOver(upgrade.paths);

    const proof = upgradeProof({
      ...upgrade.versionOneRepository,
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: recordsFolderPath(),
      },
      effects: {
        apply: vi
          .fn<ProofEffects["apply"]>()
          .mockReturnValueOnce(NOTHING_PATCHED)
          .mockReturnValueOnce(ALL_WRITTEN)
          .mockReturnValueOnce(VERSION_ONE_REMOVED),
        undo: vi.fn<ProofEffects["undo"]>(),
      },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
    });

    await expect(proof).resolves.toEqual({ outcome: "ok", value: carriedOver.carriedOver });
  });

  it("writes the version 2 debt records in the records folder it is handed", async () => {
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const handed = everyOk({
      entries: ["config/records", "config/records/debt/loop-keyword.json"] as const,
      resolve: createRepoPath,
    });
    assert(handed.outcome === "ok");
    const [recordsFolder, loopKeywordJson] = handed.value;
    const upgrade = createUpgrade(built.value);
    const carriedOver = createCarriedOver({ ...upgrade.paths, loopKeywordJson });

    const proof = upgradeProof({
      ...upgrade.versionOneRepository,
      recordsFolder,
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: recordsFolderPath(),
      },
      effects: {
        apply: vi
          .fn<ProofEffects["apply"]>()
          .mockReturnValueOnce(NOTHING_PATCHED)
          .mockReturnValueOnce(ALL_WRITTEN)
          .mockReturnValueOnce(VERSION_ONE_REMOVED),
        undo: vi.fn<ProofEffects["undo"]>(),
      },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
    });

    await expect(proof).resolves.toEqual({ outcome: "ok", value: carriedOver.carriedOver });
  });

  it("refuses before measuring when the engine cannot map a tracked version 1 projection's imports, applying nothing", async () => {
    const disciplinesEslintMjs = createRepoPath("disciplines.eslint.mjs");
    assert(disciplinesEslintMjs.outcome === "ok");
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const upgrade = createUpgrade(built.value);

    const original =
      'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-2/cd2/cd2.eslint-plugin.js";\n';
    const mapVersionOneImports = vi.fn<VersionOneImportsMapping>().mockResolvedValueOnce({
      outcome: "failed",
      error: { detail: "no selected check draws on the hone-cd2 rules" },
    });
    const apply = vi.fn<ProofEffects["apply"]>();
    const versionOneProjectionsOf = vi.fn<VersionOneProjectionsOf>();

    const proven = await upgradeProof({
      ...upgrade.versionOneRepository,
      trackedPaths: [disciplinesEslintMjs.value],
      mapVersionOneImports,
      queries: {
        fileText: {
          read: vi
            .fn<FileTextPort["read"]>()
            .mockReturnValueOnce({ outcome: "ok", value: original }),
          exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
        },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
        path: {
          join: vi.fn<PathPort["join"]>().mockReturnValueOnce("/repo/disciplines.eslint.mjs"),
          relative: vi.fn<PathPort["relative"]>(),
          directoryOf: vi.fn<PathPort["directoryOf"]>(),
        },
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>() },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>(),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>(),
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>(),
      versionOneProjectionsOf,
    });

    expect(proven).toEqual({
      outcome: "failed",
      error: {
        kind: "version-one-imports-unmapped",
        file: "disciplines.eslint.mjs",
        detail: "no selected check draws on the hone-cd2 rules",
        unrestored: [],
        removedByVersionOne: [],
      },
    });
    expect([
      mapVersionOneImports.mock.calls,
      apply.mock.calls,
      versionOneProjectionsOf.mock.calls,
    ]).toEqual([[[{ file: "disciplines.eslint.mjs", text: original }]], [], []]);
  });

  it("asks the oracle about each record, applies the patching, then the writes and obsolete projection removal, runs version 2 over every file it created, then applies the removal, undoing nothing", async () => {
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const upgrade = createUpgrade(built.value);
    const carriedOver = createCarriedOver(upgrade.paths);

    const obsolete = {
      kind: "remove-restorable-file",
      path: absoluteRootOf("/repo/hone.eslint.ts"),
      original: CONFIG_READ.value,
    } as const;
    const answer = vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(upgrade.answered);
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(NOTHING_PATCHED)
      .mockReturnValueOnce({
        ...ALL_WRITTEN,
        settled: [...ALL_WRITTEN.settled, { effect: obsolete, outcome: "applied" }],
      })
      .mockReturnValueOnce(VERSION_ONE_REMOVED);
    const undo = vi.fn<ProofEffects["undo"]>();
    const versionTwo = vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN);

    await upgradeProof({
      ...upgrade.versionOneRepository,
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: {
          ...recordsFolderPath(),
          join: joiningRecordsFolderFiles().mockReturnValueOnce("/repo/hone.eslint.ts"),
        },
      },
      effects: { apply, undo },
      oracle: { answer },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo,
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue({
        outcome: "ok",
        value: {
          projections: [upgrade.rootProjectionFile],
          entries: [
            { ...upgrade.rootProjectionFile, kind: "write" },
            { kind: "remove", file: upgrade.paths.honeEslintTs },
          ],
        },
      }),
    });

    expect([answer.mock.calls, apply.mock.calls, versionTwo.mock.calls, undo.mock.calls]).toEqual([
      [[{ records: [upgrade.carveOut] }]],
      [[PATCHING_NOTHING], [{ effects: [...WRITING.effects, obsolete] }], [REMOVING_VERSION_ONE]],
      [[{ written: carriedOver.writtenFiles }]],
      [],
    ]);
  });

  it("asks whether each planned file and each of its folders exists, and reads the config it replaces, before writing", async () => {
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const upgrade = createUpgrade(built.value);

    const kindOf = kindsOfEveryPlannedFileNew();
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ);

    await upgradeProof({
      ...upgrade.versionOneRepository,
      queries: {
        fileText: { read, exists: vi.fn<FileTextPort["exists"]>() },
        entryKind: { kindOf },
        path: recordsFolderPath(),
      },
      effects: {
        apply: vi
          .fn<ProofEffects["apply"]>()
          .mockReturnValueOnce(NOTHING_PATCHED)
          .mockReturnValueOnce(ALL_WRITTEN)
          .mockReturnValueOnce(VERSION_ONE_REMOVED),
        undo: vi.fn<ProofEffects["undo"]>(),
      },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
    });

    expect([kindOf.mock.calls, read.mock.calls]).toEqual([
      [
        [{ path: SETTINGS_PATH }],
        [{ path: DEBT_PATH }],
        [{ path: PROJECTION_PATH }],
        [{ path: REPO }],
        [{ path: DEBT_FOLDER }],
        [{ path: RECORDS_FOLDER }],
        [{ path: REPO }],
        [{ path: REPO }],
      ],
      [[{ path: CONFIG_PATH }]],
    ]);
  });

  it("removes a team rule set's version 1 files after the settings file, then the team folders it emptied", async () => {
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const upgrade = createUpgrade(built.value);

    const teamRule = absoluteRootOf("/repo/acme/rules/ACME-1/discipline.json");
    const teamFolder = absoluteRootOf("/repo/acme/rules/ACME-1");
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(NOTHING_PATCHED)
      .mockReturnValueOnce(ALL_WRITTEN)
      .mockReturnValueOnce({
        outcome: "all-applied",
        settled: [
          ...VERSION_ONE_REMOVED.settled,
          { effect: { kind: "remove-file", path: teamRule }, outcome: "applied" },
          { effect: { kind: "remove-directory-if-empty", path: teamFolder }, outcome: "applied" },
        ],
      });

    const proof = upgradeProof({
      ...upgrade.versionOneRepository,
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: teamRuleSetPath(),
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
      ruleSetLayout: {
        removed: [upgrade.paths.disciplineJson],
        folders: [upgrade.paths.acme1],
      },
    });

    await expect(proof).resolves.toMatchObject({
      outcome: "ok",
      value: {
        removed: {
          files: [CARVE_OUT_FILE, VERSION_ONE_PROJECTION, VERSION_ONE_SETTINGS, teamRule],
          folders: [VERSION_ONE_RECORDS_FOLDER, teamFolder],
        },
      },
    });
    expect(apply.mock.calls[2]).toEqual([
      {
        effects: [
          ...REMOVING_VERSION_ONE.effects,
          { kind: "remove-file", path: teamRule },
          { kind: "remove-directory-if-empty", path: teamFolder },
        ],
      },
    ]);
  });

  it("removes the declaration file beside a version 1 projection with the projection", async () => {
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const upgrade = createUpgrade(built.value);

    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present");
    const declaration = absoluteRootOf("/repo/disciplines.eslint.d.mts");
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(NOTHING_PATCHED)
      .mockReturnValueOnce(ALL_WRITTEN)
      .mockReturnValueOnce(VERSION_ONE_REMOVED);

    await upgradeProof({
      ...upgrade.versionOneRepository,
      queries: {
        fileText: { read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ), exists },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: recordsFolderPath(),
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
    });

    expect([exists.mock.calls, apply.mock.calls[2]]).toEqual([
      [[{ path: declaration }]],
      [
        {
          effects: [
            { kind: "remove-file", path: CARVE_OUT_FILE },
            { kind: "remove-directory-if-empty", path: VERSION_ONE_RECORDS_FOLDER },
            { kind: "remove-file", path: VERSION_ONE_PROJECTION },
            { kind: "remove-file", path: declaration },
            { kind: "remove-file", path: VERSION_ONE_SETTINGS },
          ],
        },
      ],
    ]);
  });

  it.each([
    {
      name: "a repository version 1 already reports uncovered",
      answeredOver: (upgrade: {
        readonly answered: Awaited<ReturnType<RecordAnswerOracle["answer"]>>;
        readonly carveOut: FileCarveOutRecord;
      }): Awaited<ReturnType<RecordAnswerOracle["answer"]>> => upgrade.answered,
      before: {
        outcome: "ok",
        value: { ...VERSION_ONE_PASSING.value, uncovered: [LOOPS_CLAUSE] },
      },
      error: {
        kind: "version-one-uncovered",
        clauses: [LOOPS_CLAUSE],
        unrestored: [],
        removedByVersionOne: [],
      },
      versionOneRuns: [[]],
    },
    {
      name: "a version 1 run that fails",
      answeredOver: (upgrade: {
        readonly answered: Awaited<ReturnType<RecordAnswerOracle["answer"]>>;
        readonly carveOut: FileCarveOutRecord;
      }): Awaited<ReturnType<RecordAnswerOracle["answer"]>> => upgrade.answered,
      before: { outcome: "failed", error: { kind: "run-failed", detail: "no selection" } },
      error: {
        kind: "version-one-run-failed",
        failure: { kind: "run-failed", detail: "no selection" },
        unrestored: [],
        removedByVersionOne: [],
      },
      versionOneRuns: [[]],
    },
    {
      name: "an oracle that cannot answer",
      answeredOver: (): Awaited<ReturnType<RecordAnswerOracle["answer"]>> => ({
        outcome: "failed",
        error: { kind: "version-one-run-failed", detail: "the eslint runner threw" },
      }),
      before: VERSION_ONE_PASSING,
      error: {
        kind: "oracle-failed",
        failure: { kind: "version-one-run-failed", detail: "the eslint runner threw" },
        unrestored: [],
        removedByVersionOne: [],
      },
      versionOneRuns: [],
    },
    {
      name: "a doubly held pair",
      answeredOver: (upgrade: {
        readonly answered: Awaited<ReturnType<RecordAnswerOracle["answer"]>>;
        readonly carveOut: FileCarveOutRecord;
      }): Awaited<ReturnType<RecordAnswerOracle["answer"]>> => ({
        outcome: "failed",
        error: { kind: "record-doubly-held", clause: "CD-15#loops", file: upgrade.carveOut.file },
      }),
      before: VERSION_ONE_PASSING,
      error: {
        kind: "oracle-failed",
        failure: {
          kind: "record-doubly-held",
          clause: "CD-15#loops",
          file: SRC_A,
        },
        unrestored: [],
        removedByVersionOne: [],
      },
      versionOneRuns: [],
    },
  ] as const)(
    "refuses, writing nothing more and undoing what version 1's own project rewrote and created, $name",
    async ({ answeredOver, before, error, versionOneRuns }) => {
      const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
      assert(built.outcome === "ok");
      const upgrade = createUpgrade(built.value);
      const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);
      const versionOne = vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(before);
      const versionTwo = vi.fn<ProofRuns["versionTwo"]>();
      const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);
      const answer = vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answeredOver(upgrade));
      const versionOneProjectionsOf = vi.fn<VersionOneProjectionsOf>().mockResolvedValue({
        ...upgrade.foundProjections,
        written: [
          { kind: "file-replaced", path: VERSION_ONE_PROJECTION, original: "drifted" },
          { kind: "file-created", path: CREATED_SLICE },
        ],
      });

      const proven = await upgradeProof({
        ...upgrade.versionOneRepository,
        queries: {
          fileText: {
            read: vi.fn<FileTextPort["read"]>(),
            exists: vi.fn<FileTextPort["exists"]>(),
          },
          entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
          path: recordsFolderPath(),
        },
        effects: { apply, undo },
        oracle: { answer },
        runs: { versionOne, versionTwo },
        versionOneProjectionsOf,
      });

      expect({
        proven,
        versionOneRuns: versionOne.mock.calls,
        versionTwoRuns: versionTwo.mock.calls,
        projectedBeforeMeasuring:
          versionOneProjectionsOf.mock.invocationCallOrder[0] < answer.mock.invocationCallOrder[0],
        undone: undo.mock.calls,
        applied: apply.mock.calls,
      }).toEqual({
        proven: { outcome: "failed", error },
        versionOneRuns,
        versionTwoRuns: [],
        projectedBeforeMeasuring: true,
        undone: [
          [
            {
              writes: [
                { kind: "file-created", path: CREATED_SLICE },
                { kind: "file-replaced", path: VERSION_ONE_PROJECTION, original: "drifted" },
              ],
            },
          ],
        ],
        applied: [[PATCHING_NOTHING]],
      });
    },
  );

  it.each([
    {
      name: "a finding",
      foundOver: (carveOut: FileCarveOutRecord): Partial<CheckReport> => ({
        findings: [
          {
            clause: LOOPS_CLAUSE,
            file: carveOut.file,
            anchor: { line: 3, column: 1 },
            snippet: "loop at the anchor",
            mechanism: AUDIT,
          },
        ],
      }),
    },
    {
      name: "an unrecorded exception",
      foundOver: (carveOut: FileCarveOutRecord): Partial<CheckReport> => ({
        unrecorded: [
          {
            kind: "config-override",
            clause: LOOPS_CLAUSE,
            file: carveOut.file,
            mechanism: AUDIT,
          },
        ],
      }),
    },
    {
      name: "a stale record",
      foundOver: (carveOut: FileCarveOutRecord): Partial<CheckReport> => ({ stale: [carveOut] }),
    },
  ] as const)("continues to version 2's check over version 1's $name", async ({ foundOver }) => {
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const upgrade = createUpgrade(built.value);
    const carriedOver = createCarriedOver(upgrade.paths);

    const versionTwo = vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN);

    const proven = await upgradeProof({
      ...upgrade.versionOneRepository,
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: recordsFolderPath(),
      },
      effects: {
        apply: vi
          .fn<ProofEffects["apply"]>()
          .mockReturnValueOnce(NOTHING_PATCHED)
          .mockReturnValueOnce(ALL_WRITTEN)
          .mockReturnValueOnce(VERSION_ONE_REMOVED),
        undo: vi.fn<ProofEffects["undo"]>(),
      },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue({
          outcome: "ok",
          value: { ...VERSION_ONE_PASSING.value, ...foundOver(upgrade.carveOut) },
        }),
        versionTwo,
      },
    });

    expect({ proven, checkedOver: versionTwo.mock.calls }).toEqual({
      proven: { outcome: "ok", value: carriedOver.carriedOver },
      checkedOver: [[{ written: carriedOver.writtenFiles }]],
    });
  });

  it("refuses, writing nothing and running nothing more, when a file it would write already exists", async () => {
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const upgrade = createUpgrade(built.value);

    const kindOf = kindsOfExistingFirstFile();
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);
    const versionTwo = vi.fn<ProofRuns["versionTwo"]>();

    const proof = upgradeProof({
      ...upgrade.versionOneRepository,
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf },
        path: recordsFolderPath(),
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>().mockReturnValue([]) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo,
      },
    });

    await expect(proof).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "write-refused",
        failure: { kind: "path-already-exists", path: SETTINGS_PATH },
        unrestored: [],
        removedByVersionOne: [],
      },
    });
    expect([kindOf.mock.calls, apply.mock.calls, versionTwo.mock.calls]).toEqual([
      [[{ path: SETTINGS_PATH }]],
      [[PATCHING_NOTHING]],
      [],
    ]);
  });

  it("undoes what it wrote, newest first, when the version 2 run fails, and removes nothing", async () => {
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const upgrade = createUpgrade(built.value);

    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(NOTHING_PATCHED)
      .mockReturnValueOnce(ALL_WRITTEN);
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);

    const proof = upgradeProof({
      ...upgrade.versionOneRepository,
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: recordsFolderPath(),
      },
      effects: { apply, undo },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue({
          outcome: "failed",
          error: { kind: "run-failed", detail: "config unreadable" },
        }),
      },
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
    expect([apply.mock.calls, undo.mock.calls]).toEqual([
      [[PATCHING_NOTHING], [WRITING]],
      [[ROLLING_BACK], [NOTHING_TO_RESTORE]],
    ]);
  });

  it("runs the record commands over what it wrote, runs the check over every file they left, and reports the records it mapped with what the commands did", async () => {
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const upgrade = createUpgrade(built.value);
    const prunedDebt = createPrunedDebt(upgrade.paths);
    const carriedOver = createCarriedOver(upgrade.paths);

    const versionTwo = vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN);
    const pruneDebt = vi.fn<RecordCommands["pruneDebt"]>().mockResolvedValue({
      outcome: "ok",
      value: {
        changes: { write: [], remove: [] },
        done: { debts: { removed: [prunedDebt], recounted: [] }, records: [], excludes: [] },
      },
    });

    const proven = await upgradeProof({
      ...upgrade.versionOneRepository,
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: recordsFolderPath(),
      },
      effects: {
        apply: vi
          .fn<ProofEffects["apply"]>()
          .mockReturnValueOnce(NOTHING_PATCHED)
          .mockReturnValueOnce(ALL_WRITTEN)
          .mockReturnValueOnce(VERSION_ONE_REMOVED),
        undo: vi.fn<ProofEffects["undo"]>(),
      },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo,
      },
      recordCommands: { ...upgrade.versionOneRepository.recordCommands, pruneDebt },
    });

    expect({ proven, checkedOver: versionTwo.mock.calls }).toEqual({
      proven: {
        outcome: "ok",
        value: {
          ...carriedOver.carriedOver,
          commandsDone: {
            removedCarried: [],
            recordedDebt: [],
            prunedDebt: [prunedDebt],
            prunedRecords: [],
            recountedDebt: [],
            projected: [],
          },
        },
      },
      checkedOver: [[{ written: carriedOver.writtenFiles }]],
    });
  });

  it("undoes what it wrote and gives the check's failing lines when version 2's check fails, removing nothing", async () => {
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const upgrade = createUpgrade(built.value);

    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(NOTHING_PATCHED)
      .mockReturnValueOnce(ALL_WRITTEN);
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);

    const proven = await upgradeProof({
      ...upgrade.versionOneRepository,
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: recordsFolderPath(),
      },
      effects: { apply, undo },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue({
          outcome: "ok",
          value: {
            report: { ...EMPTY_AFTER, findings: [upgrade.namedLoopFinding] },
            failing: ["findings (1)", "the finding's line"],
          },
        }),
      },
    });

    expect({ proven, applied: apply.mock.calls, undone: undo.mock.calls }).toEqual({
      proven: {
        outcome: "failed",
        error: {
          kind: "check-failed",
          failing: ["findings (1)", "the finding's line"],
          unrestored: [],
          removedByVersionOne: [],
        },
      },
      applied: [[PATCHING_NOTHING], [WRITING]],
      undone: [[ROLLING_BACK], [NOTHING_TO_RESTORE]],
    });
  });

  it("undoes what it wrote and stops at a record command that fails, running no later record command and no check", async () => {
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const upgrade = createUpgrade(built.value);

    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);
    const versionTwo = vi.fn<ProofRuns["versionTwo"]>();
    const recordDebt = vi.fn<RecordCommands["recordDebt"]>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "run-failed",
        failure: { context: "shared", failure: { kind: "config-absent", repo: "/repo" } },
      },
    });

    const proven = await upgradeProof({
      ...upgrade.versionOneRepository,
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: recordsFolderPath(),
      },
      effects: {
        apply: vi
          .fn<ProofEffects["apply"]>()
          .mockReturnValueOnce(NOTHING_PATCHED)
          .mockReturnValueOnce(ALL_WRITTEN),
        undo,
      },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo,
      },
      recordCommands: { ...upgrade.versionOneRepository.recordCommands, recordDebt },
    });

    expect({ proven, checked: versionTwo.mock.calls, undone: undo.mock.calls }).toEqual({
      proven: {
        outcome: "failed",
        error: {
          kind: "record-command-failed",
          command: "record-debt",
          failure: {
            kind: "run-failed",
            failure: { context: "shared", failure: { kind: "config-absent", repo: "/repo" } },
          },
          unrestored: [],
          removedByVersionOne: [],
        },
      },
      checked: [],
      undone: [[ROLLING_BACK], [NOTHING_TO_RESTORE]],
    });
  });

  it("undoes what it wrote and names each directive, before the check's verdict, when version 2 reports a directive naming no check, removing nothing", async () => {
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const upgrade = createUpgrade(built.value);

    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);

    const proof = upgradeProof({
      ...upgrade.versionOneRepository,
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: recordsFolderPath(),
      },
      effects: {
        apply: vi
          .fn<ProofEffects["apply"]>()
          .mockReturnValueOnce(NOTHING_PATCHED)
          .mockReturnValueOnce(ALL_WRITTEN),
        undo,
      },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue({
          outcome: "ok",
          value: {
            report: {
              ...EMPTY_AFTER,
              findings: [upgrade.namedLoopFinding],
              misnamed: [
                {
                  kind: "names-no-check",
                  ruleId: "hone/no-such-check",
                  file: srcA.value,
                  line: 3,
                  text: "the text",
                },
              ],
            },
            failing: ["findings (1)"],
          },
        }),
      },
    });

    await expect(proof).resolves.toMatchObject({
      outcome: "failed",
      error: {
        kind: "directives-name-no-check",
        directives: [{ ruleId: "hone/no-such-check", file: "src/a.ts", line: 3 }],
        unrestored: [],
      },
    });
    expect(undo.mock.calls).toEqual([[ROLLING_BACK], [NOTHING_TO_RESTORE]]);
  });

  it.each([
    {
      name: "the first version 1 file",
      removal: {
        outcome: "stopped",
        settled: [],
        stopped: {
          effect: { kind: "remove-file", path: CARVE_OUT_FILE },
          outcome: "failed",
          detail: "EBUSY",
        },
      },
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
      removal: {
        outcome: "stopped",
        settled: [
          { effect: { kind: "remove-file", path: CARVE_OUT_FILE }, outcome: "applied" },
          {
            effect: { kind: "remove-directory-if-empty", path: VERSION_ONE_RECORDS_FOLDER },
            outcome: "applied",
          },
        ],
        stopped: {
          effect: { kind: "remove-file", path: VERSION_ONE_PROJECTION },
          outcome: "failed",
          detail: "the removal threw",
        },
      },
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
    async ({ removal, failure, remaining }) => {
      const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
      assert(built.outcome === "ok");
      const upgrade = createUpgrade(built.value);
      const carriedOver = createCarriedOver(upgrade.paths);

      const undo = vi.fn<ProofEffects["undo"]>();

      const proof = upgradeProof({
        ...upgrade.versionOneRepository,
        queries: {
          fileText: {
            read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
            exists: vi.fn<FileTextPort["exists"]>(),
          },
          entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
          path: recordsFolderPath(),
        },
        effects: {
          apply: vi
            .fn<ProofEffects["apply"]>()
            .mockReturnValueOnce(NOTHING_PATCHED)
            .mockReturnValueOnce(ALL_WRITTEN)
            .mockReturnValueOnce(removal),
          undo,
        },
        runs: {
          versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
          versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
        },
      });

      await expect(proof).resolves.toEqual({
        outcome: "failed",
        error: {
          kind: "removal-failed",
          failure,
          remaining,
          written: carriedOver.writtenFiles,
          replaced: ["eslint.config.mjs"],
        },
      });
      expect(undo).not.toHaveBeenCalled();
    },
  );

  it("upgrades a repository whose version 1 records sit in the single file at its root, removing no folder", async () => {
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const upgrade = createUpgrade(built.value);
    const singleFileLayout = createSingleFileLayout(upgrade.paths);
    const carriedOver = createCarriedOver(upgrade.paths);

    const single = absoluteRootOf("/repo/discipline-exceptions.json");
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(NOTHING_PATCHED)
      .mockReturnValueOnce(ALL_WRITTEN)
      .mockReturnValueOnce({
        outcome: "all-applied",
        settled: [
          { effect: { kind: "remove-file", path: single }, outcome: "applied" },
          { effect: { kind: "remove-file", path: VERSION_ONE_PROJECTION }, outcome: "applied" },
          { effect: { kind: "remove-file", path: VERSION_ONE_SETTINGS }, outcome: "applied" },
        ],
      });

    const proof = upgradeProof({
      ...upgrade.versionOneRepository,
      versionOneFiles: singleFileLayout,
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: repositoryRootPath(),
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
    });

    await expect(proof).resolves.toEqual({
      outcome: "ok",
      value: {
        ...carriedOver.carriedOver,
        removed: { files: [single, VERSION_ONE_PROJECTION, VERSION_ONE_SETTINGS], folders: [] },
      },
    });
    expect(apply.mock.calls[2]).toEqual([
      {
        effects: [
          { kind: "remove-file", path: single },
          { kind: "remove-file", path: VERSION_ONE_PROJECTION },
          { kind: "remove-file", path: VERSION_ONE_SETTINGS },
        ],
      },
    ]);
  });

  it("refuses, before writing anything, a version 1 records file outside its records folder", async () => {
    const xJson = createRepoPath("tools/x.json");
    assert(xJson.outcome === "ok");
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const upgrade = createUpgrade(built.value);

    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);

    const proof = upgradeProof({
      ...upgrade.versionOneRepository,
      versionOneFiles: {
        ...upgrade.versionOneRepository.versionOneFiles,
        recordsFiles: [xJson.value],
      },
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: outsideRecordsFolderPath(),
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>().mockReturnValue([]) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>(),
      },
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
    expect(apply.mock.calls).toEqual([[PATCHING_NOTHING]]);
  });

  it("undoes what it wrote, and names what it could not restore, when the version 2 run rejects", async () => {
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const upgrade = createUpgrade(built.value);

    const undo = vi
      .fn<ProofEffects["undo"]>()
      .mockReturnValueOnce([{ written: "file-created", path: DEBT_PATH, detail: "EBUSY" }])
      .mockReturnValueOnce([]);

    const proof = upgradeProof({
      ...upgrade.versionOneRepository,
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: recordsFolderPath(),
      },
      effects: {
        apply: vi
          .fn<ProofEffects["apply"]>()
          .mockReturnValueOnce(NOTHING_PATCHED)
          .mockReturnValueOnce(ALL_WRITTEN),
        undo,
      },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi
          .fn<ProofRuns["versionTwo"]>()
          .mockRejectedValue(new Error("the runner threw")),
      },
    });

    await expect(proof).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "version-two-run-failed",
        failure: { kind: "run-failed", detail: "the runner threw" },
        unrestored: [{ written: "file-created", path: DEBT_PATH, detail: "EBUSY" }],
        removedByVersionOne: [],
      },
    });
    expect(undo.mock.calls).toEqual([[ROLLING_BACK], [NOTHING_TO_RESTORE]]);
  });

  it.each([
    {
      name: "the team config is refused and version 1 changed nothing",
      readingOver: (sources: {
        readonly projection: RepoPath;
        readonly orphan: RepoPath;
        readonly staleProjection: RepoPath;
      }): VersionOneProjectionsReading => ({
        written: [],
        removed: [],
        outcome: {
          outcome: "failed",
          error: {
            kind: "team-config-refused",
            refusal: { kind: "no-file-imports-projection", projection: sources.projection },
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
      readingOver: (sources: {
        readonly projection: RepoPath;
        readonly orphan: RepoPath;
        readonly staleProjection: RepoPath;
      }): VersionOneProjectionsReading => ({
        written: [],
        removed: [sources.orphan],
        outcome: {
          outcome: "failed",
          error: {
            kind: "team-config-refused",
            refusal: { kind: "no-file-imports-projection", projection: sources.projection },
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
      readingOver: (sources: {
        readonly projection: RepoPath;
        readonly orphan: RepoPath;
        readonly staleProjection: RepoPath;
      }): VersionOneProjectionsReading => ({
        written: [],
        removed: [sources.orphan],
        outcome: {
          outcome: "failed",
          error: { kind: "slice-left-in-place", files: [sources.staleProjection] },
        },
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
      readingOver: (): VersionOneProjectionsReading => ({
        written: [],
        removed: [],
        outcome: { outcome: "failed", error: { kind: "project-failed", detail: "disk full" } },
      }),
      error: {
        kind: "version-one-project-failed",
        detail: "disk full",
        unrestored: [],
        removedByVersionOne: [],
      },
    },
  ] as const)(
    "refuses, writing nothing and naming any slice version 1 removed, when $name",
    async ({ readingOver, error }) => {
      const staleDisciplinesEslintMjs = createRepoPath(STALE_DISCIPLINES_ESLINT_MJS);
      assert(staleDisciplinesEslintMjs.outcome === "ok");
      const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
      assert(built.outcome === "ok");
      const upgrade = createUpgrade(built.value);

      const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);

      const proof = upgradeProof({
        ...upgrade.versionOneRepository,
        queries: {
          fileText: {
            read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
            exists: vi.fn<FileTextPort["exists"]>(),
          },
          entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
          path: sliceFirstPath(),
        },
        effects: { apply, undo: vi.fn<ProofEffects["undo"]>().mockReturnValue([]) },
        runs: {
          versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
          versionTwo: vi.fn<ProofRuns["versionTwo"]>(),
        },
        versionOneProjectionsOf: vi.fn<VersionOneProjectionsOf>().mockResolvedValue(
          readingOver({
            projection: upgrade.noImporter.projection,
            orphan: upgrade.paths.orphan,
            staleProjection: staleDisciplinesEslintMjs.value,
          }),
        ),
      });

      await expect(proof).resolves.toEqual({ outcome: "failed", error });
      expect(apply.mock.calls).toEqual([[PATCHING_NOTHING]]);
    },
  );

  it("names the slice version 1 removed when that slice cannot be placed in the repository", async () => {
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const upgrade = createUpgrade(built.value);

    const proof = upgradeProof({
      ...upgrade.versionOneRepository,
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
        undo: vi.fn<ProofEffects["undo"]>().mockReturnValue([]),
      },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>(),
      },
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue({ ...upgrade.foundProjections, removed: [upgrade.paths.orphan] }),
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
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const upgrade = createUpgrade(built.value);

    const proof = upgradeProof({
      ...upgrade.versionOneRepository,
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: sliceFirstPath(),
      },
      effects: {
        apply: vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED),
        undo: vi.fn<ProofEffects["undo"]>().mockReturnValue([]),
      },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>(),
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue({
        outcome: "ok",
        value: {
          entries: [
            { ...upgrade.rootProjectionFile, kind: "write" },
            { ...SLICE_PROJECTION_FILE, file: upgrade.paths.aHoneEslintMjs, kind: "write" },
          ],
          projections: [
            upgrade.rootProjectionFile,
            { ...SLICE_PROJECTION_FILE, file: upgrade.paths.aHoneEslintMjs },
          ],
        },
      }),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue({ ...upgrade.foundProjections, removed: [upgrade.paths.orphan] }),
    });

    await expect(proof).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "plan-refused",
        refusal: {
          kind: "projections-unpaired",
          refusal: {
            kind: "version-two-projection-unpaired",
            file: "packages/a/hone.eslint.mjs",
            folder: "packages/a",
          },
        },
        unrestored: [],
        removedByVersionOne: ["old/disciplines.eslint.mjs"],
      },
    });
  });

  it("names the slice version 1 removed to restore when a file it would write already exists", async () => {
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const upgrade = createUpgrade(built.value);

    const proof = upgradeProof({
      ...upgrade.versionOneRepository,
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
        undo: vi.fn<ProofEffects["undo"]>().mockReturnValue([]),
      },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>(),
      },
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue({ ...upgrade.foundProjections, removed: [upgrade.paths.orphan] }),
    });

    await expect(proof).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "write-refused",
        failure: { kind: "path-already-exists", path: SETTINGS_PATH },
        unrestored: [],
        removedByVersionOne: ["old/disciplines.eslint.mjs"],
      },
    });
  });

  it("names the slice version 1 removed to restore, with what it rolled back, when the version 2 run fails", async () => {
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const upgrade = createUpgrade(built.value);

    const proof = upgradeProof({
      ...upgrade.versionOneRepository,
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
          .mockReturnValueOnce(ALL_WRITTEN),
        undo: vi.fn<ProofEffects["undo"]>().mockReturnValue([]),
      },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue({
          outcome: "failed",
          error: { kind: "run-failed", detail: "config unreadable" },
        }),
      },
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue({ ...upgrade.foundProjections, removed: [upgrade.paths.orphan] }),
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
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const upgrade = createUpgrade(built.value);
    const carriedOver = createCarriedOver(upgrade.paths);

    const proof = upgradeProof({
      ...upgrade.versionOneRepository,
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
          .mockReturnValueOnce(ALL_WRITTEN)
          .mockReturnValueOnce(VERSION_ONE_REMOVED),
        undo: vi.fn<ProofEffects["undo"]>(),
      },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue({ ...upgrade.foundProjections, removed: [upgrade.paths.orphan] }),
    });

    await expect(proof).resolves.toEqual({
      outcome: "ok",
      value: {
        ...carriedOver.carriedOver,
        removed: {
          files: [
            "/repo/old/disciplines.eslint.mjs",
            CARVE_OUT_FILE,
            VERSION_ONE_PROJECTION,
            VERSION_ONE_SETTINGS,
          ],
          folders: [VERSION_ONE_RECORDS_FOLDER],
        },
      },
    });
  });

  it("removes the declaration file beside a slice projection version 1's own project removed", async () => {
    const built = everyOk({ entries: UPGRADE_FILES, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const upgrade = createUpgrade(built.value);

    const exists = vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("absent")
      .mockReturnValueOnce("present");
    const sliceDeclaration = absoluteRootOf("/repo/old/disciplines.eslint.d.mts");
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(NOTHING_PATCHED)
      .mockReturnValueOnce(ALL_WRITTEN)
      .mockReturnValueOnce(VERSION_ONE_REMOVED);

    await upgradeProof({
      ...upgrade.versionOneRepository,
      queries: {
        fileText: { read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ), exists },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: sliceFirstPath(),
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue({ ...upgrade.foundProjections, removed: [upgrade.paths.orphan] }),
    });

    expect([exists.mock.calls, apply.mock.calls[2]]).toEqual([
      [[{ path: "/repo/disciplines.eslint.d.mts" }], [{ path: sliceDeclaration }]],
      [
        {
          effects: [
            { kind: "remove-file", path: CARVE_OUT_FILE },
            { kind: "remove-directory-if-empty", path: VERSION_ONE_RECORDS_FOLDER },
            { kind: "remove-file", path: VERSION_ONE_PROJECTION },
            { kind: "remove-file", path: sliceDeclaration },
            { kind: "remove-file", path: VERSION_ONE_SETTINGS },
          ],
        },
      ],
    ]);
  });
});
