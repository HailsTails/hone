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
import type { RunReport } from "../../../domain/report/run-report.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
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

const REPOSITORY_FILES = [
  "src/a.ts",
  "discipline-exceptions/cd-15.json",
  "discipline-exceptions",
  "disciplines.json",
  "hone.config.json",
  "hone-records",
] as const;

const PROJECTION_FILES = [
  "disciplines.eslint.mjs",
  "eslint.config.mjs",
  "hone.eslint.mjs",
] as const;

const REPO = "/repo";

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

const createCarveOut = ([srcA]: readonly RepoPath[]): FileCarveOutRecord => ({
  kind: "file-carve-out",
  clause: LOOPS_CLAUSE,
  mechanism: AUDIT,
  file: srcA,
  reason: "legacy loop",
});

const createCarveOutHead = (record: FileCarveOutRecord): HeadRecord => ({
  kind: "file-carve-out",
  record,
  entry: { kind: "file-carve-out", clause: "CD-15#loops", file: "src/a.ts", reason: "legacy loop" },
});

const ORIGINAL_CONFIG =
  'import disciplines from "./disciplines.eslint.mjs";\nexport default [...disciplines];\n';

const createReading = (carveOut: FileCarveOutRecord): VersionOneReading => ({
  selection: SELECTION,
  heads: [createCarveOutHead(carveOut)],
});

const createRootProjection = ([
  projection,
  teamConfig,
]: readonly RepoPath[]): VersionOneProjection => ({
  projection,
  teamConfigs: [{ file: teamConfig, text: ORIGINAL_CONFIG }],
});

const createFoundProjections = (files: readonly RepoPath[]): VersionOneProjectionsReading => ({
  written: [],
  removed: [],
  outcome: { outcome: "ok", value: [createRootProjection(files)] },
});

const EMPTY_AFTER: RunReport = {
  judged: "touched-debt",
  "nested-repositories": [],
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

const createNamedLoopFinding = ([srcA]: readonly RepoPath[]): CheckFinding => ({
  ruleSet: TOOL_RULE_SET,
  file: srcA,
  anchor: { line: 3, column: 1 },
  snippet: "the loop line",
  mechanism: AUDIT,
  check: "loop-keyword#loops",
});

const DEBT_LINE = {
  recordKind: "file-carve-out",
  clause: LOOPS_CLAUSE,
  file: "src/a.ts",
  newKind: "debt",
  check: LOOP_KEYWORD_LOOPS,
  holding: "stated",
} as const;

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

const createRootProjectionFile = ([, , projection]: readonly RepoPath[]) => ({
  file: projection,
  text: "projection text",
});

const createSliceProjectionFile = (file: RepoPath) => ({ file, text: "slice text" });

const createSingleFileLayout = ([
  ,
  ,
  ,
  settings,
  ,
  ,
  recordsFile,
]: readonly RepoPath[]): UpgradeProofRequest["versionOneFiles"] => ({
  recordsFiles: [recordsFile],
  recordsFolders: [],
  recordsRoot: { kind: "repository" },
  settings,
});

const SLICE_FILES = [
  "old/disciplines.eslint.mjs",
  "stale/disciplines.eslint.mjs",
  "disciplines.eslint.mjs",
] as const;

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

const WRITTEN_PATHS = [
  REPO,
  SETTINGS_PATH,
  DEBT_PATH,
  PROJECTION_PATH,
  CONFIG_PATH,
  RECORDS_FOLDER,
  DEBT_FOLDER,
] as const;

const REMOVAL_PATHS = [
  ...WRITTEN_PATHS,
  CARVE_OUT_FILE,
  VERSION_ONE_RECORDS_FOLDER,
  VERSION_ONE_PROJECTION,
  VERSION_ONE_SETTINGS,
] as const;

const createWrittenPaths = ([
  repo,
  settingsPath,
  debtPath,
  projectionPath,
  configPath,
  recordsFolder,
  debtFolder,
]: readonly AbsolutePath[]) => ({
  repo,
  settingsPath,
  debtPath,
  projectionPath,
  configPath,
  recordsFolder,
  debtFolder,
});

const createRemovalPaths = ([
  repo,
  settingsPath,
  debtPath,
  projectionPath,
  configPath,
  recordsFolder,
  debtFolder,
  carveOutFile,
  versionOneRecordsFolder,
  versionOneProjection,
  versionOneSettings,
]: readonly AbsolutePath[]) => ({
  repo,
  settingsPath,
  debtPath,
  projectionPath,
  configPath,
  recordsFolder,
  debtFolder,
  carveOutFile,
  versionOneRecordsFolder,
  versionOneProjection,
  versionOneSettings,
});

const REWRITTEN_CONFIG =
  'import disciplines from "./hone.eslint.mjs";\nexport default [...disciplines];\n';

const WRITTEN_FILES = [
  "hone.config.json",
  "hone-records/debt/loop-keyword.json",
  "hone.eslint.mjs",
];

const CONFIG_READ = { outcome: "ok", value: ORIGINAL_CONFIG } as const;

const createAnswered = (
  carveOut: FileCarveOutRecord,
): Awaited<ReturnType<RecordAnswerOracle["answer"]>> => ({
  outcome: "ok",
  value: [
    {
      kind: "file-carve-out",
      record: carveOut,
      answer: { credit: "findings", checks: [LOOP_KEYWORD_LOOPS] },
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

const createPrunedDebt = ([recordsFile, gone]: readonly RepoPath[]): PrunableDebt => ({
  place: { file: recordsFile, index: 0 },
  debt: {
    kind: "debt",
    symptom: LOOP_KEYWORD,
    reach: { reaches: "one-check", check: LOOP_KEYWORD_LOOPS },
    file: gone,
    holding: { held: "stated" },
  },
  reason: "file-gone",
});

const createRootProjectionFiles = (
  files: readonly RepoPath[],
): Awaited<ReturnType<ProjectionFilesOf>> => {
  const projectionFile = createRootProjectionFile(files);
  return {
    outcome: "ok",
    value: { entries: [{ ...projectionFile, kind: "write" }], projections: [projectionFile] },
  };
};

const createSliceRemoved = (
  projectionFiles: readonly RepoPath[],
  orphan: RepoPath,
): VersionOneProjectionsReading => ({
  written: [],
  removed: [orphan],
  outcome: { outcome: "ok", value: [createRootProjection(projectionFiles)] },
});

const createVersionOneRepository = (
  repoRoot: AbsolutePath,
  [, recordsFile, recordsFolderOne, settingsOne, settingsFile, recordsFolder]: readonly RepoPath[],
  carveOut: FileCarveOutRecord,
): Pick<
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
> => ({
  reading: createReading(carveOut),
  versionOneFiles: {
    recordsFiles: [recordsFile],
    recordsFolders: [],
    recordsRoot: { kind: "folder", folder: recordsFolderOne },
    settings: settingsOne,
  },
  catalogues: CATALOGUES,
  repoRoot,
  trackedPaths: [],
  mapVersionOneImports: vi.fn<VersionOneImportsMapping>(),
  settingsFormat: SETTINGS_FORMAT,
  settingsFile,
  recordsFolder,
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
        done: { debts: { removed: [], recounted: [], unraised: [] }, records: [], excludes: [] },
      },
    }),
  },
});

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
}): EffectsApplied => ({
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

const CARRIED_OVER = {
  written: WRITTEN_FILES,
  replaced: ["eslint.config.mjs"],
  removed: {
    files: [CARVE_OUT_FILE, VERSION_ONE_PROJECTION, VERSION_ONE_SETTINGS],
    folders: [VERSION_ONE_RECORDS_FOLDER],
  },
  records: [DEBT_LINE],
  commandsDone: {
    removedCarried: [],
    recordedDebt: [],
    prunedDebt: [],
    prunedRecords: [],
    recountedDebt: [],
    projected: [],
  },
};

describe("upgradeProof", () => {
  it("writes the version 2 files, runs the record commands over them, finds this version's check passes over what it wrote and removes the version 1 files", async () => {
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const answered = createAnswered(carveOut);
    const foundProjections = createFoundProjections(projectionFiles.value);
    const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
    const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createRemovalPaths(built.value);

    const proof = upgradeProof({
      ...createVersionOneRepository(paths.repo, repositoryFiles.value, carveOut),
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
          .mockReturnValueOnce(createAllWritten(paths))
          .mockReturnValueOnce(createVersionOneRemoved(paths)),
        undo: vi.fn<ProofEffects["undo"]>(),
      },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(foundProjections),
    });

    await expect(proof).resolves.toEqual({ outcome: "ok", value: CARRIED_OVER });
  });

  it("writes the version 2 settings at the settings file it is handed", async () => {
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const answered = createAnswered(carveOut);
    const foundProjections = createFoundProjections(projectionFiles.value);
    const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
    const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createRemovalPaths(built.value);
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");
    const join = joiningRecordsFolderFiles();

    await upgradeProof({
      ...createVersionOneRepository(paths.repo, repositoryFiles.value, carveOut),
      settingsFile: settingsFile.value,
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
          .mockReturnValueOnce(createAllWritten(paths))
          .mockReturnValueOnce(createVersionOneRemoved(paths)),
        undo: vi.fn<ProofEffects["undo"]>(),
      },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(foundProjections),
    });
    const [settingsJoin] = join.mock.calls;

    expect(settingsJoin).toEqual([{ segments: ["/repo", "config/hone.config.json"] }]);
  });

  it("plans the version 2 debt records in the records folder it is handed", async () => {
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const answered = createAnswered(carveOut);
    const foundProjections = createFoundProjections(projectionFiles.value);
    const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
    const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const paths = createRemovalPaths(built.value);
    const join = joiningRecordsFolderFiles();

    await upgradeProof({
      ...createVersionOneRepository(paths.repo, repositoryFiles.value, carveOut),
      recordsFolder: recordsFolder.value,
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
          .mockReturnValueOnce(createAllWritten(paths))
          .mockReturnValueOnce(createVersionOneRemoved(paths)),
        undo: vi.fn<ProofEffects["undo"]>(),
      },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(foundProjections),
    });

    expect(join).toHaveBeenCalledWith({
      segments: ["/repo", "config/records/debt/loop-keyword.json"],
    });
  });

  it("refuses before measuring when the engine cannot map a tracked version 1 projection's imports, applying nothing", async () => {
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const tracked = createRepoPath("disciplines.eslint.mjs");
    assert(tracked.outcome === "ok");
    const original =
      'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-2/cd2/cd2.eslint-plugin.js";\n';
    const mapVersionOneImports = vi.fn<VersionOneImportsMapping>().mockResolvedValueOnce({
      outcome: "failed",
      error: { detail: "no selected check draws on the hone-cd2 rules" },
    });
    const apply = vi.fn<ProofEffects["apply"]>();
    const versionOneProjectionsOf = vi.fn<VersionOneProjectionsOf>();

    const proven = await upgradeProof({
      ...createVersionOneRepository(repo.value, repositoryFiles.value, carveOut),
      trackedPaths: [tracked.value],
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
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const answered = createAnswered(carveOut);
    const foundProjections = createFoundProjections(projectionFiles.value);
    const rootProjectionFile = createRootProjectionFile(projectionFiles.value);
    const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createRemovalPaths(built.value);
    const eslintTs = createAbsoluteRoot("/repo/hone.eslint.ts");
    assert(eslintTs.outcome === "ok");
    const staleFile = createRepoPath("hone.eslint.ts");
    assert(staleFile.outcome === "ok");
    const allWritten = createAllWritten(paths);
    const obsolete = {
      kind: "remove-restorable-file",
      path: eslintTs.value,
      original: CONFIG_READ.value,
    } as const;
    const answer = vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered);
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(NOTHING_PATCHED)
      .mockReturnValueOnce({
        ...allWritten,
        settled: [...allWritten.settled, { effect: obsolete, outcome: "applied" }],
      })
      .mockReturnValueOnce(createVersionOneRemoved(paths));
    const undo = vi.fn<ProofEffects["undo"]>();
    const versionTwo = vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN);

    await upgradeProof({
      ...createVersionOneRepository(paths.repo, repositoryFiles.value, carveOut),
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
          projections: [rootProjectionFile],
          entries: [
            { ...rootProjectionFile, kind: "write" },
            { kind: "remove", file: staleFile.value },
          ],
        },
      }),
      versionOneProjectionsOf: async () => foundProjections,
    });

    expect([answer.mock.calls, apply.mock.calls, versionTwo.mock.calls, undo.mock.calls]).toEqual([
      [[{ records: [carveOut] }]],
      [[PATCHING_NOTHING], [{ effects: [...WRITING.effects, obsolete] }], [REMOVING_VERSION_ONE]],
      [[{ written: WRITTEN_FILES }]],
      [],
    ]);
  });

  it("asks whether each planned file and each of its folders exists, and reads the config it replaces, before writing", async () => {
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const answered = createAnswered(carveOut);
    const foundProjections = createFoundProjections(projectionFiles.value);
    const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
    const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createRemovalPaths(built.value);
    const kindOf = kindsOfEveryPlannedFileNew();
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ);

    await upgradeProof({
      ...createVersionOneRepository(paths.repo, repositoryFiles.value, carveOut),
      queries: {
        fileText: { read, exists: vi.fn<FileTextPort["exists"]>() },
        entryKind: { kindOf },
        path: recordsFolderPath(),
      },
      effects: {
        apply: vi
          .fn<ProofEffects["apply"]>()
          .mockReturnValueOnce(NOTHING_PATCHED)
          .mockReturnValueOnce(createAllWritten(paths))
          .mockReturnValueOnce(createVersionOneRemoved(paths)),
        undo: vi.fn<ProofEffects["undo"]>(),
      },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(foundProjections),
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

  it("removes a team rule set's version 1 files after the settings file, then the team folders it emptied", async () => {
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const answered = createAnswered(carveOut);
    const foundProjections = createFoundProjections(projectionFiles.value);
    const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
    const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createRemovalPaths(built.value);
    const team = everyOk({
      entries: ["/repo/acme/rules/ACME-1/discipline.json", "/repo/acme/rules/ACME-1"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(team.outcome === "ok");
    const [teamRuleFile, teamFolder] = team.value;
    const teamRepoPaths = everyOk({
      entries: ["acme/rules/ACME-1/discipline.json", "acme/rules/ACME-1"] as const,
      resolve: createRepoPath,
    });
    assert(teamRepoPaths.outcome === "ok");
    const [teamRepoRuleFile, teamRepoFolder] = teamRepoPaths.value;
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(NOTHING_PATCHED)
      .mockReturnValueOnce(createAllWritten(paths))
      .mockReturnValueOnce({
        outcome: "all-applied",
        settled: [
          ...createVersionOneRemoved(paths).settled,
          { effect: { kind: "remove-file", path: teamRuleFile }, outcome: "applied" },
          { effect: { kind: "remove-directory-if-empty", path: teamFolder }, outcome: "applied" },
        ],
      });

    const proof = upgradeProof({
      ...createVersionOneRepository(paths.repo, repositoryFiles.value, carveOut),
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: teamRuleSetPath(),
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(foundProjections),
      ruleSetLayout: {
        removed: [teamRepoRuleFile],
        folders: [teamRepoFolder],
      },
    });

    await expect(proof).resolves.toMatchObject({
      outcome: "ok",
      value: {
        removed: {
          files: [CARVE_OUT_FILE, VERSION_ONE_PROJECTION, VERSION_ONE_SETTINGS, teamRuleFile],
          folders: [VERSION_ONE_RECORDS_FOLDER, teamFolder],
        },
      },
    });
    expect(apply.mock.calls[2]).toEqual([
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
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const answered = createAnswered(carveOut);
    const foundProjections = createFoundProjections(projectionFiles.value);
    const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
    const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createRemovalPaths(built.value);
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present");
    const declarationRoot = createAbsoluteRoot("/repo/disciplines.eslint.d.mts");
    assert(declarationRoot.outcome === "ok");
    const declaration = declarationRoot.value;
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(NOTHING_PATCHED)
      .mockReturnValueOnce(createAllWritten(paths))
      .mockReturnValueOnce(createVersionOneRemoved(paths));

    await upgradeProof({
      ...createVersionOneRepository(paths.repo, repositoryFiles.value, carveOut),
      queries: {
        fileText: { read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ), exists },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: recordsFolderPath(),
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(foundProjections),
    });

    expect([exists.mock.calls, apply.mock.calls[2]]).toEqual([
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

  it.each([
    {
      name: "a repository version 1 already reports uncovered",
      answered: createAnswered,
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
      answered: createAnswered,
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
      answered: () =>
        ({
          outcome: "failed",
          error: { kind: "version-one-run-failed", detail: "the eslint runner threw" },
        }) as const,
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
      answered: (carveOut: FileCarveOutRecord) =>
        ({
          outcome: "failed",
          error: { kind: "record-doubly-held", clause: "CD-15#loops", file: carveOut.file },
        }) as const,
      before: VERSION_ONE_PASSING,
      error: {
        kind: "oracle-failed",
        failure: {
          kind: "record-doubly-held",
          clause: "CD-15#loops",
          file: "src/a.ts",
        },
        unrestored: [],
        removedByVersionOne: [],
      },
      versionOneRuns: [],
    },
  ] as const)(
    "refuses, writing nothing more and undoing what version 1's own project rewrote and created, $name",
    async ({ answered, before, error, versionOneRuns }) => {
      const built = everyOk({
        entries: [REPO, VERSION_ONE_PROJECTION, CREATED_SLICE] as const,
        resolve: createAbsoluteRoot,
      });
      assert(built.outcome === "ok");
      const [repo, versionOneProjection, createdSlice] = built.value;
      const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
      assert(repositoryFiles.outcome === "ok");
      const carveOut = createCarveOut(repositoryFiles.value);
      const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
      assert(projectionFiles.outcome === "ok");
      const foundProjections = createFoundProjections(projectionFiles.value);
      const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);
      const versionOne = vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(before);
      const versionTwo = vi.fn<ProofRuns["versionTwo"]>();
      const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);
      const answer = vi
        .fn<RecordAnswerOracle["answer"]>()
        .mockResolvedValue(answered(carveOut));
      const versionOneProjectionsOf = vi.fn<VersionOneProjectionsOf>().mockResolvedValue({
        ...foundProjections,
        written: [
          { kind: "file-replaced", path: versionOneProjection, original: "drifted" },
          { kind: "file-created", path: createdSlice },
        ],
      });

      const proven = await upgradeProof({
        ...createVersionOneRepository(repo, repositoryFiles.value, carveOut),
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
        projectionFilesOf: vi
          .fn<ProjectionFilesOf>()
          .mockResolvedValue(createRootProjectionFiles(projectionFiles.value)),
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
                { kind: "file-created", path: createdSlice },
                { kind: "file-replaced", path: versionOneProjection, original: "drifted" },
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
      found: (carveOut: FileCarveOutRecord) =>
        ({
          findings: [
            {
              clause: LOOPS_CLAUSE,
              file: carveOut.file,
              anchor: { line: 3, column: 1 },
              snippet: "loop at the anchor",
              mechanism: AUDIT,
            },
          ],
        }) as const,
    },
    {
      name: "an unrecorded exception",
      found: (carveOut: FileCarveOutRecord) =>
        ({
          unrecorded: [
            {
              kind: "config-override",
              clause: LOOPS_CLAUSE,
              file: carveOut.file,
              mechanism: AUDIT,
            },
          ],
        }) as const,
    },
    {
      name: "a stale record",
      found: (carveOut: FileCarveOutRecord) => ({ stale: [carveOut] }) as const,
    },
  ] as const)("continues to this version's check over version 1's $name", async ({ found }) => {
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const answered = createAnswered(carveOut);
    const foundProjections = createFoundProjections(projectionFiles.value);
    const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
    const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createRemovalPaths(built.value);
    const versionTwo = vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN);

    const proven = await upgradeProof({
      ...createVersionOneRepository(paths.repo, repositoryFiles.value, carveOut),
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
          .mockReturnValueOnce(createAllWritten(paths))
          .mockReturnValueOnce(createVersionOneRemoved(paths)),
        undo: vi.fn<ProofEffects["undo"]>(),
      },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue({
          outcome: "ok",
          value: { ...VERSION_ONE_PASSING.value, ...found(carveOut) },
        }),
        versionTwo,
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(foundProjections),
    });

    expect({ proven, checkedOver: versionTwo.mock.calls }).toEqual({
      proven: { outcome: "ok", value: CARRIED_OVER },
      checkedOver: [[{ written: WRITTEN_FILES }]],
    });
  });

  it("refuses, writing nothing and running nothing more, when a file it would write already exists", async () => {
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const answered = createAnswered(carveOut);
    const foundProjections = createFoundProjections(projectionFiles.value);
    const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
    const built = everyOk({ entries: [REPO, SETTINGS_PATH] as const, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const [repo, settingsPath] = built.value;
    const kindOf = kindsOfExistingFirstFile();
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);
    const versionTwo = vi.fn<ProofRuns["versionTwo"]>();

    const proof = upgradeProof({
      ...createVersionOneRepository(repo, repositoryFiles.value, carveOut),
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf },
        path: recordsFolderPath(),
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>().mockReturnValue([]) },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo,
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(foundProjections),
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
    expect([kindOf.mock.calls, apply.mock.calls, versionTwo.mock.calls]).toEqual([
      [[{ path: settingsPath }]],
      [[PATCHING_NOTHING]],
      [],
    ]);
  });

  it("undoes what it wrote, newest first, when the version 2 run fails, and removes nothing", async () => {
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const answered = createAnswered(carveOut);
    const foundProjections = createFoundProjections(projectionFiles.value);
    const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
    const built = everyOk({ entries: WRITTEN_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createWrittenPaths(built.value);
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(NOTHING_PATCHED)
      .mockReturnValueOnce(createAllWritten(paths));
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);

    const proof = upgradeProof({
      ...createVersionOneRepository(paths.repo, repositoryFiles.value, carveOut),
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: recordsFolderPath(),
      },
      effects: { apply, undo },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue({
          outcome: "failed",
          error: { kind: "run-failed", detail: "config unreadable" },
        }),
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(foundProjections),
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
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const answered = createAnswered(carveOut);
    const foundProjections = createFoundProjections(projectionFiles.value);
    const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
    const pruned = everyOk({
      entries: ["hone-records/debt/loop-keyword.json", "src/gone.ts"] as const,
      resolve: createRepoPath,
    });
    assert(pruned.outcome === "ok");
    const prunedDebt = createPrunedDebt(pruned.value);
    const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createRemovalPaths(built.value);
    const repository = createVersionOneRepository(paths.repo, repositoryFiles.value, carveOut);
    const versionTwo = vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN);
    const pruneDebt = vi.fn<RecordCommands["pruneDebt"]>().mockResolvedValue({
      outcome: "ok",
      value: {
        changes: { write: [], remove: [] },
        done: {
          debts: { removed: [prunedDebt], recounted: [], unraised: [] },
          records: [],
          excludes: [],
        },
      },
    });

    const proven = await upgradeProof({
      ...repository,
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
          .mockReturnValueOnce(createAllWritten(paths))
          .mockReturnValueOnce(createVersionOneRemoved(paths)),
        undo: vi.fn<ProofEffects["undo"]>(),
      },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo,
      },
      recordCommands: { ...repository.recordCommands, pruneDebt },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(foundProjections),
    });

    expect({ proven, checkedOver: versionTwo.mock.calls }).toEqual({
      proven: {
        outcome: "ok",
        value: {
          ...CARRIED_OVER,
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
      checkedOver: [[{ written: WRITTEN_FILES }]],
    });
  });

  it("undoes what it wrote and gives the check's failing lines when this version's check fails, removing nothing", async () => {
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const answered = createAnswered(carveOut);
    const foundProjections = createFoundProjections(projectionFiles.value);
    const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
    const built = everyOk({ entries: WRITTEN_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createWrittenPaths(built.value);
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(NOTHING_PATCHED)
      .mockReturnValueOnce(createAllWritten(paths));
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);

    const proven = await upgradeProof({
      ...createVersionOneRepository(paths.repo, repositoryFiles.value, carveOut),
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: recordsFolderPath(),
      },
      effects: { apply, undo },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue({
          outcome: "ok",
          value: {
            report: { ...EMPTY_AFTER, findings: [createNamedLoopFinding(repositoryFiles.value)] },
            failing: ["findings (1)", "the finding's line"],
          },
        }),
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(foundProjections),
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
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const answered = createAnswered(carveOut);
    const foundProjections = createFoundProjections(projectionFiles.value);
    const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
    const built = everyOk({ entries: WRITTEN_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createWrittenPaths(built.value);
    const repository = createVersionOneRepository(paths.repo, repositoryFiles.value, carveOut);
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
      ...repository,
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
          .mockReturnValueOnce(createAllWritten(paths)),
        undo,
      },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo,
      },
      recordCommands: { ...repository.recordCommands, recordDebt },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(foundProjections),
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
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const [srcA] = repositoryFiles.value;
    const answered = createAnswered(carveOut);
    const foundProjections = createFoundProjections(projectionFiles.value);
    const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
    const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createRemovalPaths(built.value);
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);

    const proof = upgradeProof({
      ...createVersionOneRepository(paths.repo, repositoryFiles.value, carveOut),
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
          .mockReturnValueOnce(createAllWritten(paths)),
        undo,
      },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue({
          outcome: "ok",
          value: {
            report: {
              ...EMPTY_AFTER,
              findings: [createNamedLoopFinding(repositoryFiles.value)],
              misnamed: [
                {
                  kind: "names-no-check",
                  ruleId: "hone/no-such-check",
                  file: srcA,
                  line: 3,
                  text: "the text",
                },
              ],
            },
            failing: ["findings (1)"],
          },
        }),
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(foundProjections),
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
      createRemoval: (paths: {
        readonly carveOutFile: AbsolutePath;
        readonly versionOneRecordsFolder: AbsolutePath;
        readonly versionOneProjection: AbsolutePath;
      }): EffectsApplied => ({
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
      }): EffectsApplied => ({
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
      const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
      assert(repositoryFiles.outcome === "ok");
      const carveOut = createCarveOut(repositoryFiles.value);
      const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
      assert(projectionFiles.outcome === "ok");
      const answered = createAnswered(carveOut);
      const foundProjections = createFoundProjections(projectionFiles.value);
      const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
      const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
      assert(built.outcome === "ok");
      const paths = createRemovalPaths(built.value);
      const undo = vi.fn<ProofEffects["undo"]>();

      const proof = upgradeProof({
        ...createVersionOneRepository(paths.repo, repositoryFiles.value, carveOut),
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
            .mockReturnValueOnce(createAllWritten(paths))
            .mockReturnValueOnce(createRemoval(paths)),
          undo,
        },
        oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
        runs: {
          versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
          versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
        },
        projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
        versionOneProjectionsOf: vi
          .fn<VersionOneProjectionsOf>()
          .mockResolvedValue(foundProjections),
      });

      await expect(proof).resolves.toEqual({
        outcome: "failed",
        error: {
          kind: "removal-failed",
          failure,
          remaining,
          written: WRITTEN_FILES,
          replaced: ["eslint.config.mjs"],
        },
      });
      expect(undo).not.toHaveBeenCalled();
    },
  );

  it("upgrades a repository whose version 1 records sit in the single file at its root, removing no folder", async () => {
    const repositoryFiles = everyOk({
      entries: [...REPOSITORY_FILES, "discipline-exceptions.json"] as const,
      resolve: createRepoPath,
    });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const answered = createAnswered(carveOut);
    const foundProjections = createFoundProjections(projectionFiles.value);
    const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
    const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createRemovalPaths(built.value);
    const singleRoot = createAbsoluteRoot("/repo/discipline-exceptions.json");
    assert(singleRoot.outcome === "ok");
    const single = singleRoot.value;
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(NOTHING_PATCHED)
      .mockReturnValueOnce(createAllWritten(paths))
      .mockReturnValueOnce({
        outcome: "all-applied",
        settled: [
          { effect: { kind: "remove-file", path: single }, outcome: "applied" },
          { effect: { kind: "remove-file", path: paths.versionOneProjection }, outcome: "applied" },
          { effect: { kind: "remove-file", path: paths.versionOneSettings }, outcome: "applied" },
        ],
      });

    const proof = upgradeProof({
      ...createVersionOneRepository(paths.repo, repositoryFiles.value, carveOut),
      versionOneFiles: createSingleFileLayout(repositoryFiles.value),
      queries: {
        fileText: {
          read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
          exists: vi.fn<FileTextPort["exists"]>(),
        },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: repositoryRootPath(),
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(foundProjections),
    });

    await expect(proof).resolves.toEqual({
      outcome: "ok",
      value: {
        ...CARRIED_OVER,
        removed: {
          files: [single, paths.versionOneProjection, paths.versionOneSettings],
          folders: [],
        },
      },
    });
    expect(apply.mock.calls[2]).toEqual([
      {
        effects: [
          { kind: "remove-file", path: single },
          { kind: "remove-file", path: paths.versionOneProjection },
          { kind: "remove-file", path: paths.versionOneSettings },
        ],
      },
    ]);
  });

  it("refuses, before writing anything, a version 1 records file outside its records folder", async () => {
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const answered = createAnswered(carveOut);
    const foundProjections = createFoundProjections(projectionFiles.value);
    const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const outside = createRepoPath("tools/x.json");
    assert(outside.outcome === "ok");
    const repository = createVersionOneRepository(repo.value, repositoryFiles.value, carveOut);
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);

    const proof = upgradeProof({
      ...repository,
      versionOneFiles: {
        ...repository.versionOneFiles,
        recordsFiles: [outside.value],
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
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>(),
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(foundProjections),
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
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const answered = createAnswered(carveOut);
    const foundProjections = createFoundProjections(projectionFiles.value);
    const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
    const built = everyOk({ entries: WRITTEN_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createWrittenPaths(built.value);
    const undo = vi
      .fn<ProofEffects["undo"]>()
      .mockReturnValueOnce([{ written: "file-created", path: paths.debtPath, detail: "EBUSY" }])
      .mockReturnValueOnce([]);

    const proof = upgradeProof({
      ...createVersionOneRepository(paths.repo, repositoryFiles.value, carveOut),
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
          .mockReturnValueOnce(createAllWritten(paths)),
        undo,
      },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi
          .fn<ProofRuns["versionTwo"]>()
          .mockRejectedValue(new Error("the runner threw")),
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(foundProjections),
    });

    await expect(proof).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "version-two-run-failed",
        failure: { kind: "run-failed", detail: "the runner threw" },
        unrestored: [{ written: "file-created", path: paths.debtPath, detail: "EBUSY" }],
        removedByVersionOne: [],
      },
    });
    expect(undo.mock.calls).toEqual([[ROLLING_BACK], [NOTHING_TO_RESTORE]]);
  });

  it.each([
    {
      name: "the team config is refused and version 1 changed nothing",
      reading: ([, , projection]: readonly RepoPath[]) =>
        ({
          written: [],
          removed: [],
          outcome: {
            outcome: "failed",
            error: {
              kind: "team-config-refused",
              refusal: { kind: "no-file-imports-projection", projection },
            },
          },
        }) as const,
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
      reading: ([orphan, , projection]: readonly RepoPath[]) =>
        ({
          written: [],
          removed: [orphan],
          outcome: {
            outcome: "failed",
            error: {
              kind: "team-config-refused",
              refusal: { kind: "no-file-imports-projection", projection },
            },
          },
        }) as const,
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
      reading: ([orphan, stale]: readonly RepoPath[]) =>
        ({
          written: [],
          removed: [orphan],
          outcome: { outcome: "failed", error: { kind: "slice-left-in-place", files: [stale] } },
        }) as const,
      error: {
        kind: "plan-refused",
        refusal: { kind: "slice-left-in-place", files: ["stale/disciplines.eslint.mjs"] },
        unrestored: [],
        removedByVersionOne: ["old/disciplines.eslint.mjs"],
      },
    },
    {
      name: "version 1's project fails",
      reading: () =>
        ({
          written: [],
          removed: [],
          outcome: { outcome: "failed", error: { kind: "project-failed", detail: "disk full" } },
        }) as const,
      error: {
        kind: "version-one-project-failed",
        detail: "disk full",
        unrestored: [],
        removedByVersionOne: [],
      },
    },
  ] as const)(
    "refuses, writing nothing and naming any slice version 1 removed, when $name",
    async ({ reading, error }) => {
      const repo = createAbsoluteRoot(REPO);
      assert(repo.outcome === "ok");
      const sliceFiles = everyOk({ entries: SLICE_FILES, resolve: createRepoPath });
      assert(sliceFiles.outcome === "ok");
      const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
      assert(repositoryFiles.outcome === "ok");
      const carveOut = createCarveOut(repositoryFiles.value);
      const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
      assert(projectionFiles.outcome === "ok");
      const answered = createAnswered(carveOut);
      const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
      const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);

      const proof = upgradeProof({
        ...createVersionOneRepository(repo.value, repositoryFiles.value, carveOut),
        queries: {
          fileText: {
            read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
            exists: vi.fn<FileTextPort["exists"]>(),
          },
          entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
          path: sliceFirstPath(),
        },
        effects: { apply, undo: vi.fn<ProofEffects["undo"]>().mockReturnValue([]) },
        oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
        runs: {
          versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
          versionTwo: vi.fn<ProofRuns["versionTwo"]>(),
        },
        projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
        versionOneProjectionsOf: vi
          .fn<VersionOneProjectionsOf>()
          .mockResolvedValue(reading(sliceFiles.value)),
      });

      await expect(proof).resolves.toEqual({ outcome: "failed", error });
      expect(apply.mock.calls).toEqual([[PATCHING_NOTHING]]);
    },
  );

  it("names the slice version 1 removed when that slice cannot be placed in the repository", async () => {
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const orphan = createRepoPath("old/disciplines.eslint.mjs");
    assert(orphan.outcome === "ok");
    const answered = createAnswered(carveOut);
    const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
    const sliceRemoved = createSliceRemoved(projectionFiles.value, orphan.value);
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");

    const proof = upgradeProof({
      ...createVersionOneRepository(repo.value, repositoryFiles.value, carveOut),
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
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>(),
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
      versionOneProjectionsOf: vi.fn<VersionOneProjectionsOf>().mockResolvedValue(sliceRemoved),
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
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const slice = everyOk({
      entries: ["old/disciplines.eslint.mjs", "packages/a/hone.eslint.mjs"] as const,
      resolve: createRepoPath,
    });
    assert(slice.outcome === "ok");
    const [orphan, sliceFile] = slice.value;
    const answered = createAnswered(carveOut);
    const rootProjectionFile = createRootProjectionFile(projectionFiles.value);
    const sliceProjectionFile = createSliceProjectionFile(sliceFile);
    const sliceRemoved = createSliceRemoved(projectionFiles.value, orphan);
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");

    const proof = upgradeProof({
      ...createVersionOneRepository(repo.value, repositoryFiles.value, carveOut),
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
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>(),
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue({
        outcome: "ok",
        value: {
          entries: [
            { ...rootProjectionFile, kind: "write" },
            { ...sliceProjectionFile, kind: "write" },
          ],
          projections: [rootProjectionFile, sliceProjectionFile],
        },
      }),
      versionOneProjectionsOf: vi.fn<VersionOneProjectionsOf>().mockResolvedValue(sliceRemoved),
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
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const orphan = createRepoPath("old/disciplines.eslint.mjs");
    assert(orphan.outcome === "ok");
    const answered = createAnswered(carveOut);
    const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
    const sliceRemoved = createSliceRemoved(projectionFiles.value, orphan.value);
    const built = everyOk({ entries: [REPO, SETTINGS_PATH] as const, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const [repo, settingsPath] = built.value;

    const proof = upgradeProof({
      ...createVersionOneRepository(repo, repositoryFiles.value, carveOut),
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
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>(),
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
      versionOneProjectionsOf: vi.fn<VersionOneProjectionsOf>().mockResolvedValue(sliceRemoved),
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
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const orphan = createRepoPath("old/disciplines.eslint.mjs");
    assert(orphan.outcome === "ok");
    const answered = createAnswered(carveOut);
    const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
    const sliceRemoved = createSliceRemoved(projectionFiles.value, orphan.value);
    const built = everyOk({ entries: WRITTEN_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createWrittenPaths(built.value);

    const proof = upgradeProof({
      ...createVersionOneRepository(paths.repo, repositoryFiles.value, carveOut),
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
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
      versionOneProjectionsOf: vi.fn<VersionOneProjectionsOf>().mockResolvedValue(sliceRemoved),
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
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const orphan = createRepoPath("old/disciplines.eslint.mjs");
    assert(orphan.outcome === "ok");
    const answered = createAnswered(carveOut);
    const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
    const sliceRemoved = createSliceRemoved(projectionFiles.value, orphan.value);
    const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createRemovalPaths(built.value);

    const proof = upgradeProof({
      ...createVersionOneRepository(paths.repo, repositoryFiles.value, carveOut),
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
          .mockReturnValueOnce(createAllWritten(paths))
          .mockReturnValueOnce(createVersionOneRemoved(paths)),
        undo: vi.fn<ProofEffects["undo"]>(),
      },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
      versionOneProjectionsOf: vi.fn<VersionOneProjectionsOf>().mockResolvedValue(sliceRemoved),
    });

    await expect(proof).resolves.toEqual({
      outcome: "ok",
      value: {
        ...CARRIED_OVER,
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
    const repositoryFiles = everyOk({ entries: REPOSITORY_FILES, resolve: createRepoPath });
    assert(repositoryFiles.outcome === "ok");
    const carveOut = createCarveOut(repositoryFiles.value);
    const projectionFiles = everyOk({ entries: PROJECTION_FILES, resolve: createRepoPath });
    assert(projectionFiles.outcome === "ok");
    const orphan = createRepoPath("old/disciplines.eslint.mjs");
    assert(orphan.outcome === "ok");
    const answered = createAnswered(carveOut);
    const rootProjectionFiles = createRootProjectionFiles(projectionFiles.value);
    const sliceRemoved = createSliceRemoved(projectionFiles.value, orphan.value);
    const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createRemovalPaths(built.value);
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
      .mockReturnValueOnce(createAllWritten(paths))
      .mockReturnValueOnce(createVersionOneRemoved(paths));

    await upgradeProof({
      ...createVersionOneRepository(paths.repo, repositoryFiles.value, carveOut),
      queries: {
        fileText: { read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ), exists },
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: sliceFirstPath(),
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(rootProjectionFiles),
      versionOneProjectionsOf: vi.fn<VersionOneProjectionsOf>().mockResolvedValue(sliceRemoved),
    });

    expect([exists.mock.calls, apply.mock.calls[2]]).toEqual([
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
