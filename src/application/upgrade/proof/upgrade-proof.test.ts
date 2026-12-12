import { assert, describe, expect, it, vi } from "vitest";

import type { CheckFinding } from "../../../domain/finding/governance.ts";
import type {
  Check,
  Engine,
  Principle,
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
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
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

const SETTINGS_ADDRESSES = ["CD-15#loops", "CD-27#test-body-logic", "CD-13#layering"] as const;

const LOOP_KEYWORD_LOOPS = {
  name: "loops",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/loops.md",
  engines: [WALKER, ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const LOOP_KEYWORD_TEST_BODY = {
  name: "test-body",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/test-body.md",
  engines: [WALKER],
  forms: ["a-for-loop"],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const REBINDING_TEST_BODY = {
  name: "test-body",
  symptom: REBINDING,
  page: "rebinding/test-body.md",
  engines: [WALKER],
  forms: ["a-let"],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const createCatalogues = (addresses: {
  readonly loops: ClauseAddress;
  readonly testBody: ClauseAddress;
  readonly layering: ClauseAddress;
}): readonly RuleSetCatalogue[] => {
  const loopKeywordLoops: Check = { ...LOOP_KEYWORD_LOOPS, clause: addresses.loops };

  const settingsCatalogue: SymptomCatalogue = {
    principles: [NO_HIDDEN_EFFECTS],
    rules: [],
    cases: [],
    recipes: [],
    recordKinds: [AUTHORISED_LOCATION_KIND, DEBT_KIND],
    symptoms: [LOOP_KEYWORD, REBINDING],
    clauses: [
      { clause: addresses.loops, sight: { kind: "one-symptom", symptom: LOOP_KEYWORD } },
      {
        clause: addresses.testBody,
        sight: {
          kind: "symptom-by-form",
          forms: [
            { form: "a-for-loop", symptom: LOOP_KEYWORD },
            { form: "a-let", symptom: REBINDING },
          ],
        },
      },
      { clause: addresses.layering, sight: { kind: "one-symptom", symptom: REBINDING } },
    ],
    checks: [
      loopKeywordLoops,
      { ...LOOP_KEYWORD_TEST_BODY, clause: addresses.testBody },
      { ...REBINDING_TEST_BODY, clause: addresses.testBody },
    ],
    namedBans: [],
  };

  return [
    { ruleSet: TOOL_RULE_SET, catalogue: { ...settingsCatalogue, checks: [loopKeywordLoops] } },
  ];
};

const SRC_A = repoPathOf("src/a.ts");

const REPO = "/repo";

const createCarveOut = (addresses: { readonly loops: ClauseAddress }): FileCarveOutRecord => ({
  kind: "file-carve-out",
  clause: addresses.loops,
  mechanism: AUDIT,
  file: SRC_A,
  reason: "legacy loop",
});

const ORIGINAL_CONFIG =
  'import disciplines from "./disciplines.eslint.mjs";\nexport default [...disciplines];\n';

const createReading = (request: { readonly carveOut: FileCarveOutRecord }): VersionOneReading => {
  const selection: ConsumerSelectionFile = {
    version: 1,
    ruleSets: [],
    clauses: [[request.carveOut.clause, { state: "run", mechanism: AUDIT }]],
    exclude: [],
    eslintConfigRoots: [],
    fileExceptionWhyChains: "required",
    reportOutput: "full",
    assessment: { forfeiture: "this-run" },
    clauseSettings: [],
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

  return { selection, heads: [carveOutHead] };
};

const ROOT_PROJECTION: VersionOneProjection = {
  projection: repoPathOf("disciplines.eslint.mjs"),
  teamConfigs: [{ file: repoPathOf("eslint.config.mjs"), text: ORIGINAL_CONFIG }],
};

const FOUND_PROJECTIONS: VersionOneProjectionsReading = {
  written: [],
  removed: [],
  outcome: { outcome: "ok", value: [ROOT_PROJECTION] },
};

const ORPHAN = repoPathOf("old/disciplines.eslint.mjs");

const EMPTY_AFTER: RunReport = {
  judged: "touched-debt",
  "nested-repositories": [],
  excluded: [],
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

const NAMED_LOOP_FINDING: CheckFinding = {
  ruleSet: TOOL_RULE_SET,
  file: SRC_A,
  anchor: { line: 3, column: 1 },
  snippet: "the loop line",
  mechanism: AUDIT,
  check: "loop-keyword#loops",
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

const ROOT_PROJECTION_FILE = { file: repoPathOf("hone.eslint.mjs"), text: "projection text" };

const SLICE_PROJECTION_FILE = {
  file: repoPathOf("packages/a/hone.eslint.mjs"),
  text: "slice text",
};

const SINGLE_FILE_LAYOUT: UpgradeProofRequest["versionOneFiles"] = {
  recordsFiles: [repoPathOf("discipline-exceptions.json")],
  recordsFolders: [],
  recordsRoot: { kind: "repository" },
  settings: repoPathOf("disciplines.json"),
};

const NO_IMPORTER = {
  kind: "no-file-imports-projection",
  projection: repoPathOf("disciplines.eslint.mjs"),
} as const;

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
  repoPathOf("hone.config.json"),
  repoPathOf("hone-records/debt/loop-keyword.json"),
  repoPathOf("hone.eslint.mjs"),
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
        checks: [{ ...LOOP_KEYWORD_LOOPS, clause: request.carveOut.clause }],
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

const createPrunedDebt = (addresses: { readonly loops: ClauseAddress }): PrunableDebt => {
  const loopKeywordLoops: Check = { ...LOOP_KEYWORD_LOOPS, clause: addresses.loops };

  return {
    place: { file: repoPathOf("hone-records/debt/loop-keyword.json"), index: 0 },
    debt: {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "one-check", check: loopKeywordLoops },
      file: repoPathOf("src/gone.ts"),
      holding: { held: "stated" },
    },
    reason: "file-gone",
  };
};

const ROOT_PROJECTION_FILES: Awaited<ReturnType<ProjectionFilesOf>> = {
  outcome: "ok",
  value: {
    entries: [{ ...ROOT_PROJECTION_FILE, kind: "write" }],
    projections: [ROOT_PROJECTION_FILE],
  },
};

const OBSOLETE_PROJECTION_FILES: Awaited<ReturnType<ProjectionFilesOf>> = {
  outcome: "ok",
  value: {
    projections: [ROOT_PROJECTION_FILE],
    entries: [
      { ...ROOT_PROJECTION_FILE, kind: "write" },
      { kind: "remove", file: repoPathOf("hone.eslint.ts") },
    ],
  },
};

const SLICE_REMOVED: VersionOneProjectionsReading = {
  written: [],
  removed: [ORPHAN],
  outcome: { outcome: "ok", value: [ROOT_PROJECTION] },
};

const createVersionOneRepository = (request: {
  readonly repoRoot: AbsolutePath;
  readonly carveOut: FileCarveOutRecord;
  readonly testBody: ClauseAddress;
  readonly layering: ClauseAddress;
}): Pick<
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
  reading: createReading(request),
  versionOneFiles: {
    recordsFiles: [repoPathOf("discipline-exceptions/cd-15.json")],
    recordsFolders: [],
    recordsRoot: { kind: "folder", folder: repoPathOf("discipline-exceptions") },
    settings: repoPathOf("disciplines.json"),
  },
  catalogues: createCatalogues({ ...request, loops: request.carveOut.clause }),
  repoRoot: request.repoRoot,
  trackedPaths: [],
  mapVersionOneImports: vi.fn<VersionOneImportsMapping>(),
  settingsFormat: SETTINGS_FORMAT,
  settingsFile: repoPathOf("hone.config.json"),
  recordsFolder: repoPathOf("hone-records"),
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

const createConfigText = (): UpgradeProofRequest["queries"]["fileText"] => ({
  read: vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ),
  exists: vi.fn<FileTextPort["exists"]>(),
});

const createPassingRuns = (): ProofRuns => ({
  versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
  versionTwo: vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN),
});

const createFoundProjections = () =>
  vi.fn<VersionOneProjectionsOf>().mockResolvedValue(FOUND_PROJECTIONS);

const createApplyingEach = (
  paths: Parameters<typeof createAllWritten>[0] & Parameters<typeof createVersionOneRemoved>[0],
) =>
  vi
    .fn<ProofEffects["apply"]>()
    .mockReturnValueOnce(NOTHING_PATCHED)
    .mockReturnValueOnce(createAllWritten(paths))
    .mockReturnValueOnce(createVersionOneRemoved(paths));

const REFUSAL_PATHS = [REPO, VERSION_ONE_PROJECTION, CREATED_SLICE] as const;

const REFUSED_BEFORE_WRITING = {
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
};

const createCarriedOver = (addresses: { readonly loops: ClauseAddress }) => ({
  written: WRITTEN_FILES,
  replaced: ["eslint.config.mjs"],
  removed: {
    files: [CARVE_OUT_FILE, VERSION_ONE_PROJECTION, VERSION_ONE_SETTINGS],
    folders: [VERSION_ONE_RECORDS_FOLDER],
  },
  records: [
    {
      recordKind: "file-carve-out",
      clause: addresses.loops,
      file: repoPathOf("src/a.ts"),
      newKind: "debt",
      check: { ...LOOP_KEYWORD_LOOPS, clause: addresses.loops },
      holding: "stated",
    },
  ],
  commandsDone: {
    removedCarried: [],
    recordedDebt: [],
    prunedDebt: [],
    prunedRecords: [],
    recountedDebt: [],
    projected: [],
  },
});

describe("upgradeProof", () => {
  it("writes the version 2 files, runs the record commands over them, finds this version's check passes over what it wrote and removes the version 1 files", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const carveOut = createCarveOut({ loops });
    const answered = createAnswered({ carveOut });
    const carriedOver = createCarriedOver({ loops });
    const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createRemovalPaths(built.value);

    const proof = upgradeProof({
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering }),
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
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(FOUND_PROJECTIONS),
    });

    await expect(proof).resolves.toEqual({ outcome: "ok", value: carriedOver });
  });

  it("writes the version 2 settings at the settings file it is handed", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const carveOut = createCarveOut({ loops });
    const answered = createAnswered({ carveOut });
    const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createRemovalPaths(built.value);
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");
    const join = joiningRecordsFolderFiles();

    await upgradeProof({
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering }),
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
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(FOUND_PROJECTIONS),
    });
    const [settingsJoin] = join.mock.calls;

    expect(settingsJoin).toEqual([{ segments: ["/repo", "config/hone.config.json"] }]);
  });

  it("plans the version 2 debt records in the records folder it is handed", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const carveOut = createCarveOut({ loops });
    const answered = createAnswered({ carveOut });
    const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const paths = createRemovalPaths(built.value);
    const join = joiningRecordsFolderFiles();

    await upgradeProof({
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering }),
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
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(FOUND_PROJECTIONS),
    });

    expect(join).toHaveBeenCalledWith({
      segments: ["/repo", "config/records/debt/loop-keyword.json"],
    });
  });

  it("refuses before measuring when the engine cannot map a tracked version 1 projection's imports, applying nothing", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const carveOut = createCarveOut({ loops });
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const original =
      'import piece0 from "@hailstails/hone/mechanisms/eslint/CD-2/cd2/cd2.eslint-plugin.js";\n';
    const mapVersionOneImports = vi.fn<VersionOneImportsMapping>().mockResolvedValueOnce({
      outcome: "failed",
      error: { detail: "no selected check draws on the hone-cd2 rules" },
    });
    const apply = vi.fn<ProofEffects["apply"]>();
    const versionOneProjectionsOf = vi.fn<VersionOneProjectionsOf>();

    const proven = await upgradeProof({
      ...createVersionOneRepository({ repoRoot: repo.value, carveOut, testBody, layering }),
      trackedPaths: [repoPathOf("disciplines.eslint.mjs")],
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
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const carveOut = createCarveOut({ loops });
    const answered = createAnswered({ carveOut });
    const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createRemovalPaths(built.value);
    const eslintTs = createAbsoluteRoot("/repo/hone.eslint.ts");
    assert(eslintTs.outcome === "ok");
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
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering }),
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
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(OBSOLETE_PROJECTION_FILES),
      versionOneProjectionsOf: async () => FOUND_PROJECTIONS,
    });

    expect([answer.mock.calls, apply.mock.calls, versionTwo.mock.calls, undo.mock.calls]).toEqual([
      [[{ records: [carveOut] }]],
      [[PATCHING_NOTHING], [{ effects: [...WRITING.effects, obsolete] }], [REMOVING_VERSION_ONE]],
      [[{ written: WRITTEN_FILES }]],
      [],
    ]);
  });

  it("asks whether each planned file and each of its folders exists, and reads the config it replaces, before writing", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const carveOut = createCarveOut({ loops });
    const answered = createAnswered({ carveOut });
    const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createRemovalPaths(built.value);
    const kindOf = kindsOfEveryPlannedFileNew();
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue(CONFIG_READ);

    await upgradeProof({
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering }),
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
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(FOUND_PROJECTIONS),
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
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const carveOut = createCarveOut({ loops });
    const answered = createAnswered({ carveOut });
    const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createRemovalPaths(built.value);
    const team = everyOk({
      entries: ["/repo/acme/rules/ACME-1/discipline.json", "/repo/acme/rules/ACME-1"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(team.outcome === "ok");
    const [teamRuleFile, teamFolder] = team.value;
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
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering }),
      queries: {
        fileText: createConfigText(),
        entryKind: { kindOf: kindsOfEveryPlannedFileNew() },
        path: teamRuleSetPath(),
      },
      effects: { apply, undo: vi.fn<ProofEffects["undo"]>() },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: createPassingRuns(),
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
      versionOneProjectionsOf: createFoundProjections(),
      ruleSetLayout: {
        removed: [repoPathOf("acme/rules/ACME-1/discipline.json")],
        folders: [repoPathOf("acme/rules/ACME-1")],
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
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const carveOut = createCarveOut({ loops });
    const answered = createAnswered({ carveOut });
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
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering }),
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
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(FOUND_PROJECTIONS),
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

  it("refuses, writing nothing more and undoing what version 1's own project rewrote and created, a repository version 1 already reports uncovered", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const carveOut = createCarveOut({ loops });
    const built = everyOk({ entries: REFUSAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const [repo, versionOneProjection, createdSlice] = built.value;
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);
    const versionOne = vi.fn<ProofRuns["versionOne"]>().mockResolvedValue({
      outcome: "ok",
      value: { ...VERSION_ONE_PASSING.value, uncovered: [loops] },
    });
    const versionTwo = vi.fn<ProofRuns["versionTwo"]>();
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);
    const answered = createAnswered({ carveOut });
    const answer = vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered);
    const versionOneProjectionsOf = vi.fn<VersionOneProjectionsOf>().mockResolvedValue({
      ...FOUND_PROJECTIONS,
      written: [
        { kind: "file-replaced", path: versionOneProjection, original: "drifted" },
        { kind: "file-created", path: createdSlice },
      ],
    });

    const proven = await upgradeProof({
      ...createVersionOneRepository({ repoRoot: repo, carveOut, testBody, layering }),
      queries: {
        fileText: { read: vi.fn<FileTextPort["read"]>(), exists: vi.fn<FileTextPort["exists"]>() },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
        path: recordsFolderPath(),
      },
      effects: { apply, undo },
      oracle: { answer },
      runs: { versionOne, versionTwo },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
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
      proven: {
        outcome: "failed",
        error: {
          kind: "version-one-uncovered",
          clauses: [loops],
          unrestored: [],
          removedByVersionOne: [],
        },
      },
      versionOneRuns: [[]],
      ...REFUSED_BEFORE_WRITING,
    });
  });

  it("refuses, writing nothing more and undoing what version 1's own project rewrote and created, a version 1 run that fails", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const carveOut = createCarveOut({ loops });
    const built = everyOk({ entries: REFUSAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const [repo, versionOneProjection, createdSlice] = built.value;
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);
    const versionOne = vi.fn<ProofRuns["versionOne"]>().mockResolvedValue({
      outcome: "failed",
      error: { kind: "run-failed", detail: "no selection" },
    });
    const versionTwo = vi.fn<ProofRuns["versionTwo"]>();
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);
    const answered = createAnswered({ carveOut });
    const answer = vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered);
    const versionOneProjectionsOf = vi.fn<VersionOneProjectionsOf>().mockResolvedValue({
      ...FOUND_PROJECTIONS,
      written: [
        { kind: "file-replaced", path: versionOneProjection, original: "drifted" },
        { kind: "file-created", path: createdSlice },
      ],
    });

    const proven = await upgradeProof({
      ...createVersionOneRepository({ repoRoot: repo, carveOut, testBody, layering }),
      queries: {
        fileText: { read: vi.fn<FileTextPort["read"]>(), exists: vi.fn<FileTextPort["exists"]>() },
        entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>() },
        path: recordsFolderPath(),
      },
      effects: { apply, undo },
      oracle: { answer },
      runs: { versionOne, versionTwo },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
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
      proven: {
        outcome: "failed",
        error: {
          kind: "version-one-run-failed",
          failure: { kind: "run-failed", detail: "no selection" },
          unrestored: [],
          removedByVersionOne: [],
        },
      },
      versionOneRuns: [[]],
      ...REFUSED_BEFORE_WRITING,
    });
  });

  it.each([
    {
      name: "an oracle that cannot answer",
      answered: {
        outcome: "failed",
        error: { kind: "version-one-run-failed", detail: "the eslint runner threw" },
      },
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
      answered: {
        outcome: "failed",
        error: { kind: "record-doubly-held", clause: "CD-15#loops", file: repoPathOf("src/a.ts") },
      },
      before: VERSION_ONE_PASSING,
      error: {
        kind: "oracle-failed",
        failure: {
          kind: "record-doubly-held",
          clause: "CD-15#loops",
          file: repoPathOf("src/a.ts"),
        },
        unrestored: [],
        removedByVersionOne: [],
      },
      versionOneRuns: [],
    },
  ] as const)(
    "refuses, writing nothing more and undoing what version 1's own project rewrote and created, $name",
    async ({ answered, before, error, versionOneRuns }) => {
      const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
      assert(addresses.outcome === "ok");
      const [loops, testBody, layering] = addresses.value;
      const carveOut = createCarveOut({ loops });
      const built = everyOk({ entries: REFUSAL_PATHS, resolve: createAbsoluteRoot });
      assert(built.outcome === "ok");
      const [repo, versionOneProjection, createdSlice] = built.value;
      const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);
      const versionOne = vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(before);
      const versionTwo = vi.fn<ProofRuns["versionTwo"]>();
      const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);
      const answer = vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered);
      const versionOneProjectionsOf = vi.fn<VersionOneProjectionsOf>().mockResolvedValue({
        ...FOUND_PROJECTIONS,
        written: [
          { kind: "file-replaced", path: versionOneProjection, original: "drifted" },
          { kind: "file-created", path: createdSlice },
        ],
      });

      const proven = await upgradeProof({
        ...createVersionOneRepository({ repoRoot: repo, carveOut, testBody, layering }),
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
        projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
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
        ...REFUSED_BEFORE_WRITING,
      });
    },
  );

  it.each([
    {
      name: "a finding",
      section: "findings",
      entry: {
        file: repoPathOf("src/a.ts"),
        anchor: { line: 3, column: 1 },
        snippet: "loop at the anchor",
        mechanism: AUDIT,
      },
    },
    {
      name: "an unrecorded exception",
      section: "unrecorded",
      entry: { kind: "config-override", file: repoPathOf("src/a.ts"), mechanism: AUDIT },
    },
    {
      name: "a stale record",
      section: "stale",
      entry: { kind: "file-carve-out", mechanism: AUDIT, file: SRC_A, reason: "legacy loop" },
    },
  ] as const)(
    "continues to this version's check when version 1 reports $name",
    async ({ section, entry }) => {
      const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
      assert(addresses.outcome === "ok");
      const [loops, testBody, layering] = addresses.value;
      const carveOut = createCarveOut({ loops });
      const answered = createAnswered({ carveOut });
      const carriedOver = createCarriedOver({ loops });
      const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
      assert(built.outcome === "ok");
      const paths = createRemovalPaths(built.value);
      const versionTwo = vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN);

      const proven = await upgradeProof({
        ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering }),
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
            value: { ...VERSION_ONE_PASSING.value, [section]: [{ ...entry, clause: loops }] },
          }),
          versionTwo,
        },
        projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
        versionOneProjectionsOf: vi
          .fn<VersionOneProjectionsOf>()
          .mockResolvedValue(FOUND_PROJECTIONS),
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
    const carveOut = createCarveOut({ loops });
    const answered = createAnswered({ carveOut });
    const built = everyOk({ entries: [REPO, SETTINGS_PATH] as const, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const [repo, settingsPath] = built.value;
    const kindOf = kindsOfExistingFirstFile();
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);
    const versionTwo = vi.fn<ProofRuns["versionTwo"]>();

    const proof = upgradeProof({
      ...createVersionOneRepository({ repoRoot: repo, carveOut, testBody, layering }),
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
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(FOUND_PROJECTIONS),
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
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const carveOut = createCarveOut({ loops });
    const answered = createAnswered({ carveOut });
    const built = everyOk({ entries: WRITTEN_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createWrittenPaths(built.value);
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(NOTHING_PATCHED)
      .mockReturnValueOnce(createAllWritten(paths));
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);

    const proof = upgradeProof({
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering }),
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
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(FOUND_PROJECTIONS),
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
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const carveOut = createCarveOut({ loops });
    const answered = createAnswered({ carveOut });
    const carriedOver = createCarriedOver({ loops });
    const prunedDebt = createPrunedDebt({ loops });
    const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createRemovalPaths(built.value);
    const repository = createVersionOneRepository({
      repoRoot: paths.repo,
      carveOut,
      testBody,
      layering,
    });
    const versionTwo = vi.fn<ProofRuns["versionTwo"]>().mockResolvedValue(AFTER_RUN);
    const prunedDebts = { removed: [prunedDebt], recounted: [], unraised: [] };
    const pruneDebt = vi.fn<RecordCommands["pruneDebt"]>().mockResolvedValue({
      outcome: "ok",
      value: {
        changes: { write: [], remove: [] },
        done: { debts: prunedDebts, records: [], excludes: [] },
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
      effects: { apply: createApplyingEach(paths), undo: vi.fn<ProofEffects["undo"]>() },
      oracle: { answer: vi.fn<RecordAnswerOracle["answer"]>().mockResolvedValue(answered) },
      runs: {
        versionOne: vi.fn<ProofRuns["versionOne"]>().mockResolvedValue(VERSION_ONE_PASSING),
        versionTwo,
      },
      recordCommands: { ...repository.recordCommands, pruneDebt },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(FOUND_PROJECTIONS),
    });

    expect({ proven, checkedOver: versionTwo.mock.calls }).toEqual({
      proven: {
        outcome: "ok",
        value: {
          ...carriedOver,
          commandsDone: { ...carriedOver.commandsDone, prunedDebt: [prunedDebt] },
        },
      },
      checkedOver: [[{ written: WRITTEN_FILES }]],
    });
  });

  it("undoes what it wrote and gives the check's failing lines when this version's check fails, removing nothing", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const carveOut = createCarveOut({ loops });
    const answered = createAnswered({ carveOut });
    const built = everyOk({ entries: WRITTEN_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createWrittenPaths(built.value);
    const apply = vi
      .fn<ProofEffects["apply"]>()
      .mockReturnValueOnce(NOTHING_PATCHED)
      .mockReturnValueOnce(createAllWritten(paths));
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);

    const proven = await upgradeProof({
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering }),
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
            report: { ...EMPTY_AFTER, findings: [NAMED_LOOP_FINDING] },
            failing: ["findings (1)", "the finding's line"],
          },
        }),
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(FOUND_PROJECTIONS),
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
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const carveOut = createCarveOut({ loops });
    const answered = createAnswered({ carveOut });
    const built = everyOk({ entries: WRITTEN_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createWrittenPaths(built.value);
    const repository = createVersionOneRepository({
      repoRoot: paths.repo,
      carveOut,
      testBody,
      layering,
    });
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);
    const versionTwo = vi.fn<ProofRuns["versionTwo"]>();
    const recordDebt = vi
      .fn<RecordCommands["recordDebt"]>()
      .mockResolvedValue({ outcome: "failed", error: CONFIG_ABSENT });

    const proven = await upgradeProof({
      ...repository,
      queries: {
        fileText: createConfigText(),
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
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
      versionOneProjectionsOf: createFoundProjections(),
    });

    expect({ proven, checked: versionTwo.mock.calls, undone: undo.mock.calls }).toEqual({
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
      undone: [[ROLLING_BACK], [NOTHING_TO_RESTORE]],
    });
  });

  it("undoes what it wrote and names each directive, before the check's verdict, when version 2 reports a directive naming no check, removing nothing", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const carveOut = createCarveOut({ loops });
    const answered = createAnswered({ carveOut });
    const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createRemovalPaths(built.value);
    const undo = vi.fn<ProofEffects["undo"]>().mockReturnValue([]);

    const proof = upgradeProof({
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering }),
      queries: {
        fileText: createConfigText(),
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
              findings: [NAMED_LOOP_FINDING],
              misnamed: [
                {
                  kind: "names-no-check",
                  ruleId: "hone/no-such-check",
                  file: repoPathOf("src/a.ts"),
                  line: 3,
                  text: "the text",
                },
              ],
            },
            failing: ["findings (1)"],
          },
        }),
      },
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
      versionOneProjectionsOf: createFoundProjections(),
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
      const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
      assert(addresses.outcome === "ok");
      const [loops, testBody, layering] = addresses.value;
      const carveOut = createCarveOut({ loops });
      const answered = createAnswered({ carveOut });
      const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
      assert(built.outcome === "ok");
      const paths = createRemovalPaths(built.value);
      const undo = vi.fn<ProofEffects["undo"]>();

      const proof = upgradeProof({
        ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering }),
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
        projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
        versionOneProjectionsOf: vi
          .fn<VersionOneProjectionsOf>()
          .mockResolvedValue(FOUND_PROJECTIONS),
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
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const carveOut = createCarveOut({ loops });
    const answered = createAnswered({ carveOut });
    const carriedOver = createCarriedOver({ loops });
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
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering }),
      versionOneFiles: SINGLE_FILE_LAYOUT,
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
      runs: createPassingRuns(),
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(FOUND_PROJECTIONS),
    });

    await expect(proof).resolves.toEqual({
      outcome: "ok",
      value: {
        ...carriedOver,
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
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const carveOut = createCarveOut({ loops });
    const answered = createAnswered({ carveOut });
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const repository = createVersionOneRepository({
      repoRoot: repo.value,
      carveOut,
      testBody,
      layering,
    });
    const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);

    const proof = upgradeProof({
      ...repository,
      versionOneFiles: {
        ...repository.versionOneFiles,
        recordsFiles: [repoPathOf("tools/x.json")],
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
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(FOUND_PROJECTIONS),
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
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const carveOut = createCarveOut({ loops });
    const answered = createAnswered({ carveOut });
    const built = everyOk({ entries: WRITTEN_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createWrittenPaths(built.value);
    const undo = vi
      .fn<ProofEffects["undo"]>()
      .mockReturnValueOnce([{ written: "file-created", path: paths.debtPath, detail: "EBUSY" }])
      .mockReturnValueOnce([]);

    const proof = upgradeProof({
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering }),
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
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
      versionOneProjectionsOf: vi
        .fn<VersionOneProjectionsOf>()
        .mockResolvedValue(FOUND_PROJECTIONS),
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
      reading: {
        written: [],
        removed: [],
        outcome: {
          outcome: "failed",
          error: { kind: "team-config-refused", refusal: NO_IMPORTER },
        },
      },
      error: {
        kind: "plan-refused",
        refusal: { kind: "team-config-refused", refusal: NO_IMPORTER },
        unrestored: [],
        removedByVersionOne: [],
      },
    },
    {
      name: "the team config is refused after version 1 removed a slice",
      reading: {
        written: [],
        removed: [ORPHAN],
        outcome: {
          outcome: "failed",
          error: { kind: "team-config-refused", refusal: NO_IMPORTER },
        },
      },
      error: {
        kind: "plan-refused",
        refusal: { kind: "team-config-refused", refusal: NO_IMPORTER },
        unrestored: [],
        removedByVersionOne: ["old/disciplines.eslint.mjs"],
      },
    },
    {
      name: "version 1 left a slice in place",
      reading: {
        written: [],
        removed: [ORPHAN],
        outcome: {
          outcome: "failed",
          error: {
            kind: "slice-left-in-place",
            files: [repoPathOf("stale/disciplines.eslint.mjs")],
          },
        },
      },
      error: {
        kind: "plan-refused",
        refusal: { kind: "slice-left-in-place", files: ["stale/disciplines.eslint.mjs"] },
        unrestored: [],
        removedByVersionOne: ["old/disciplines.eslint.mjs"],
      },
    },
    {
      name: "version 1's project fails",
      reading: {
        written: [],
        removed: [],
        outcome: { outcome: "failed", error: { kind: "project-failed", detail: "disk full" } },
      },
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
      const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
      assert(addresses.outcome === "ok");
      const [loops, testBody, layering] = addresses.value;
      const carveOut = createCarveOut({ loops });
      const answered = createAnswered({ carveOut });
      const repo = createAbsoluteRoot(REPO);
      assert(repo.outcome === "ok");
      const apply = vi.fn<ProofEffects["apply"]>().mockReturnValueOnce(NOTHING_PATCHED);

      const proof = upgradeProof({
        ...createVersionOneRepository({ repoRoot: repo.value, carveOut, testBody, layering }),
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
        projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
        versionOneProjectionsOf: vi.fn<VersionOneProjectionsOf>().mockResolvedValue(reading),
      });

      await expect(proof).resolves.toEqual({ outcome: "failed", error });
      expect(apply.mock.calls).toEqual([[PATCHING_NOTHING]]);
    },
  );

  it("names the slice version 1 removed when that slice cannot be placed in the repository", async () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const carveOut = createCarveOut({ loops });
    const answered = createAnswered({ carveOut });
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");

    const proof = upgradeProof({
      ...createVersionOneRepository({ repoRoot: repo.value, carveOut, testBody, layering }),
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
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
      versionOneProjectionsOf: vi.fn<VersionOneProjectionsOf>().mockResolvedValue(SLICE_REMOVED),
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
    const carveOut = createCarveOut({ loops });
    const answered = createAnswered({ carveOut });
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");

    const proof = upgradeProof({
      ...createVersionOneRepository({ repoRoot: repo.value, carveOut, testBody, layering }),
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
            { ...ROOT_PROJECTION_FILE, kind: "write" },
            { ...SLICE_PROJECTION_FILE, kind: "write" },
          ],
          projections: [ROOT_PROJECTION_FILE, SLICE_PROJECTION_FILE],
        },
      }),
      versionOneProjectionsOf: vi.fn<VersionOneProjectionsOf>().mockResolvedValue(SLICE_REMOVED),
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
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const carveOut = createCarveOut({ loops });
    const answered = createAnswered({ carveOut });
    const built = everyOk({ entries: [REPO, SETTINGS_PATH] as const, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const [repo, settingsPath] = built.value;

    const proof = upgradeProof({
      ...createVersionOneRepository({ repoRoot: repo, carveOut, testBody, layering }),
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
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
      versionOneProjectionsOf: vi.fn<VersionOneProjectionsOf>().mockResolvedValue(SLICE_REMOVED),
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
    const carveOut = createCarveOut({ loops });
    const answered = createAnswered({ carveOut });
    const built = everyOk({ entries: WRITTEN_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createWrittenPaths(built.value);

    const proof = upgradeProof({
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering }),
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
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
      versionOneProjectionsOf: vi.fn<VersionOneProjectionsOf>().mockResolvedValue(SLICE_REMOVED),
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
    const carveOut = createCarveOut({ loops });
    const answered = createAnswered({ carveOut });
    const carriedOver = createCarriedOver({ loops });
    const built = everyOk({ entries: REMOVAL_PATHS, resolve: createAbsoluteRoot });
    assert(built.outcome === "ok");
    const paths = createRemovalPaths(built.value);

    const proof = upgradeProof({
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering }),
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
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
      versionOneProjectionsOf: vi.fn<VersionOneProjectionsOf>().mockResolvedValue(SLICE_REMOVED),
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
    const carveOut = createCarveOut({ loops });
    const answered = createAnswered({ carveOut });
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
      ...createVersionOneRepository({ repoRoot: paths.repo, carveOut, testBody, layering }),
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
      projectionFilesOf: vi.fn<ProjectionFilesOf>().mockResolvedValue(ROOT_PROJECTION_FILES),
      versionOneProjectionsOf: vi.fn<VersionOneProjectionsOf>().mockResolvedValue(SLICE_REMOVED),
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
