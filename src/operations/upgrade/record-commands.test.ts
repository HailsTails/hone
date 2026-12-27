import { assert, describe, expect, it, vi } from "vitest";

import type { BaseReads } from "../../application/ports/base-reads.ts";
import type { NamedEngineRun } from "../../application/ports/engine/engine-run.ts";
import type { RecordsEditor } from "../../application/ports/records/records-editor.ts";
import type { RecordsSource } from "../../application/ports/records/records-source.ts";
import type { SettingsListEditor } from "../../application/ports/settings/settings-list-editor.ts";
import type { SettingsText } from "../../application/ports/settings/settings-text.ts";
import type { NamedSettingsReading } from "../../application/run/settings/read-settings.ts";
import type { VersionTwoStages } from "../../application/run/version-two-run.ts";
import { createRuleContent } from "../../domain/language-layer/rule-content.ts";
import type {
  Check,
  RecordKind,
  Symptom,
  SymptomCatalogue,
} from "../../domain/language-layer/symptom-catalogue.ts";
import type { PlacedRecord } from "../../domain/records/hone-records/hone-record.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../domain/repository/repo-paths.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { createEdition } from "../../domain/rule-set/create-edition.ts";
import type { Edition } from "../../domain/rule-set/edition-types.ts";
import type { BoundCheckMeasurement } from "../../domain/runner/check-observations.ts";
import type { OverrideForfeiture } from "../../domain/settings/assessment.ts";
import { DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import { createRecordCommands, type FoundTreeReach } from "./record-commands.ts";

const DEBT_KIND: RecordKind = {
  name: "debt",
  title: "Debt",
  phrase: "debt",
  todaysFormat: "file-carve-out",
};

const AUTHORISED_LOCATION_KIND: RecordKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const CATALOGUE: SymptomCatalogue = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [DEBT_KIND, AUTHORISED_LOCATION_KIND],
  symptoms: [],
  reviewOnlyChecks: [],
  namedBans: [],
  checks: [],
};

const CONTENT = createRuleContent({
  catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: CATALOGUE }],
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
  runSettings: { reportOutput: "actionable", assessment: { forfeiture: "this-run" } },
  eslintConfigLookup: { lookup: "detected" },
  eslintProjectionKind: "mjs",
  target: undefined,
  conventions: DEFAULT_CONVENTIONS,
  content: CONTENT,
  notes: [],
};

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

const CURRENT_ESLINT_RUN: NamedEngineRun = {
  mechanism: "eslint",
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

const createCarriedLoopLocation = (request: {
  readonly recordsFile: RepoPath;
  readonly file: RepoPath;
}): PlacedRecord => ({
  place: { file: request.recordsFile, index: 0 },
  record: {
    kind: "authorised-location",
    symptom: LOOP_KEYWORD,
    reach: { reaches: "one-check", check: { symptom: LOOP_KEYWORD, name: "for-statements" } },
    file: request.file,
    holding: {
      held: "carried",
      entry: {},
      lacks: ["case"],
      standing: { judgement: "unjudged", cause: "base-not-measured" },
      binding: {},
    },
  },
});

const UNEDITED_SETTINGS = {
  settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
  settingsListEditor: { remove: vi.fn<SettingsListEditor["remove"]>() },
};

const UNUSED_RECORDS_EDITOR: RecordsEditor = {
  documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>(),
  placeOfAddition: vi.fn<RecordsEditor["placeOfAddition"]>(),
  mapRepointingsToDocuments: vi.fn<RecordsEditor["mapRepointingsToDocuments"]>(),
  mapRecountsToDocuments: vi.fn<RecordsEditor["mapRecountsToDocuments"]>(),
  replaceEvidence: vi.fn<RecordsEditor["replaceEvidence"]>(),
  documentsWithRemoved: vi.fn<RecordsEditor["documentsWithRemoved"]>(),
};

const PROJECT_COMMAND = "hone project --repo /repo";

const createHoldingStages = (request: {
  readonly records: readonly PlacedRecord[];
  readonly run: NamedEngineRun;
}): VersionTwoStages => ({
  catalogue: vi
    .fn<VersionTwoStages["catalogue"]>()
    .mockReturnValue({ outcome: "ok", value: CATALOGUE }),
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
    changedFiles: vi.fn<BaseReads["changedFiles"]>(),
    landing: vi.fn<BaseReads["landing"]>().mockResolvedValue([]),
  }),
  records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({
    outcome: "ok",
    value: {
      records: request.records,
      refused: [],
      notes: [],
      base: { measured: "yes", placements: [] },
    },
  }),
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
    .mockResolvedValue({ outcome: "ok", value: [request.run] }),
  projections: vi.fn<VersionTwoStages["projections"]>().mockResolvedValue({
    outcome: "ok",
    value: [],
  }),
  renamed: vi
    .fn<VersionTwoStages["renamed"]>()
    .mockReturnValue({ measured: "yes", renamed: new Map() }),
  touched: vi
    .fn<VersionTwoStages["touched"]>()
    .mockReturnValue({ measured: "yes", paths: new Set() }),
});

const LOOP_ADDRESS = "loop-keyword#for-statements";

const LOOP_CHECK: Check = {
  name: "for-statements",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/for-statements.md",
  engines: [{ name: "eslint" }],
  forms: [],
  findingSpecifics: [],
};

const LOOP_CATALOGUE: SymptomCatalogue = {
  ...CATALOGUE,
  symptoms: [LOOP_KEYWORD],
  checks: [LOOP_CHECK],
};

const LOOP_CONTENT = createRuleContent({
  catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: LOOP_CATALOGUE }],
});

const createLoopSettings = ({
  edition,
  ...overrides
}: {
  readonly edition: Edition;
  readonly forfeiture?: OverrideForfeiture;
}): NamedSettingsReading => ({
  ...SETTINGS,
  content: LOOP_CONTENT,
  selection: {
    ...SETTINGS.selection,
    selected: [
      {
        address: { ruleSet: TOOL_RULE_SET, check: LOOP_ADDRESS },
        exceptions: "allowed",
        binding: {
          address: LOOP_ADDRESS,
          ruleSet: TOOL_RULE_SET,
          engine: "eslint",
          checkOptions: { kind: "piece" },
          pieceRoot: "/install/loop",
          settings: {},
          settingValues: {},
          anchor: { kind: "file" },
          edition,
        },
        editions: {
          declared: [edition],
          default: edition,
          latest: edition,
        },
        ...overrides,
      },
    ],
  },
});

const RECORD_PATHS = {
  recordsFolder: "hone-records",
  settingsFile: "hone.config.json",
  source: "src/a.ts",
};

describe("createRecordCommands", () => {
  it("projects over the found tree of the files written, giving the projected files to write and remove", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projection = createRepoPath("hone.eslint.mjs");
    assert(projection.outcome === "ok");
    const staleProjection = createRepoPath("hone.eslint.ts");
    assert(staleProjection.outcome === "ok");
    const stages = createHoldingStages({ records: [], run: CURRENT_ESLINT_RUN });
    vi.mocked(stages.projections).mockResolvedValue({
      outcome: "ok",
      value: [
        { kind: "write", file: projection.value, text: "the projection" },
        { kind: "remove", file: staleProjection.value },
      ],
    });
    const reach = vi
      .fn<(request: { readonly written: readonly string[] }) => FoundTreeReach>()
      .mockReturnValue({ stages, recordsSourceFor: vi.fn() });
    const written = { written: [settingsFile.value] };
    const commands = createRecordCommands({
      reach,
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: {
        ...UNUSED_RECORDS_EDITOR,
        mapRecountsToDocuments: vi
          .fn<RecordsEditor["mapRecountsToDocuments"]>()
          .mockReturnValue({ outcome: "ok", value: [] }),
      },
      ...UNEDITED_SETTINGS,
      settingsFile: settingsFile.value,
      projectCommand: PROJECT_COMMAND,
    });

    const projected = await commands.project(written);

    const reachedFor = reach.mock.calls;

    expect({ projected, reachedFor }).toEqual({
      projected: {
        outcome: "ok",
        value: {
          write: [{ file: "hone.eslint.mjs", text: "the projection" }],
          remove: ["hone.eslint.ts"],
        },
      },
      reachedFor: [[written]],
    });
  });

  it("removes each carried record in a written file that answers nothing, giving the edited records file to write", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const paths = { ...RECORD_PATHS, recordsFile: "hone-records/held.json" };
    assert(areRepoPaths(paths));
    const { recordsFolder, settingsFile, recordsFile, source } = paths;
    const carried = createCarriedLoopLocation({ recordsFile, file: source });
    const documents = [{ file: recordsFile, document: { version: 2, records: [{}] } }];
    const documentsWithRemoved = vi.fn<RecordsEditor["documentsWithRemoved"]>().mockReturnValue({
      outcome: "ok",
      value: {
        write: [{ file: recordsFile, document: { version: 2, records: [] } }],
        remove: [],
      },
    });
    const commands = createRecordCommands({
      reach: () => ({
        stages: createHoldingStages({ records: [carried], run: CURRENT_ESLINT_RUN }),
        recordsSourceFor: () => ({ read: () => ({ outcome: "ok", value: documents }) }),
      }),
      repoRoot: repoRoot.value,
      recordsFolder,
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: { ...UNUSED_RECORDS_EDITOR, documentsWithRemoved },
      ...UNEDITED_SETTINGS,
      settingsFile,
      projectCommand: PROJECT_COMMAND,
    });

    const removed = await commands.removeCarried({ written: [recordsFile] });

    const removedPlaces = documentsWithRemoved.mock.calls;

    expect({ removed, removedPlaces }).toEqual({
      removed: {
        outcome: "ok",
        value: {
          changes: {
            write: [{ file: recordsFile, text: '{\n  "version": 2,\n  "records": []\n}\n' }],
            remove: [],
          },
          done: [carried],
        },
      },
      removedPlaces: [[{ documents, places: [carried.place] }]],
    });
  });

  it("keeps a carried authorised location in a tracked file when the settings do not run its check", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const paths = { ...RECORD_PATHS, recordsFile: "hone-records/held.json" };
    assert(areRepoPaths(paths));
    const { recordsFolder, settingsFile, recordsFile, source } = paths;
    const carried = createCarriedLoopLocation({ recordsFile, file: source });
    const settings = vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
      outcome: "ok",
      value: { ...SETTINGS, content: LOOP_CONTENT },
    });
    const tree = vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
      outcome: "ok",
      value: {
        tree: { tracked: [source], unchecked: [], declaredConfigRoots: [] },
        nestedRepositories: [],
        unmatchedExcludes: [],
        unmatchedFixtures: [],
        fixtureFiles: [],
      },
    });
    const commands = createRecordCommands({
      reach: () => ({
        stages: {
          ...createHoldingStages({ records: [carried], run: CURRENT_ESLINT_RUN }),
          settings,
          tree,
        },
        recordsSourceFor: vi.fn(),
      }),
      repoRoot: repoRoot.value,
      recordsFolder,
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: UNUSED_RECORDS_EDITOR,
      ...UNEDITED_SETTINGS,
      settingsFile,
      projectCommand: PROJECT_COMMAND,
    });

    const removed = await commands.removeCarried({ written: [recordsFile] });

    expect(removed).toEqual({
      outcome: "ok",
      value: { changes: { write: [], remove: [] }, done: [] },
    });
  });

  it("asks for no base when removing carried records, reading from the base left unmeasured", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const stages = createHoldingStages({ records: [], run: CURRENT_ESLINT_RUN });
    const commands = createRecordCommands({
      reach: () => ({
        stages,
        recordsSourceFor: () => ({
          read: vi.fn<RecordsSource["read"]>().mockReturnValue({ outcome: "ok", value: [] }),
        }),
      }),
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: UNUSED_RECORDS_EDITOR,
      settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
      settingsFile: settingsFile.value,
      settingsListEditor: { remove: vi.fn<SettingsListEditor["remove"]>() },
      projectCommand: PROJECT_COMMAND,
    });

    await commands.removeCarried({ written: [] });

    const baseCalls = vi.mocked(stages.base).mock.calls;
    const readsCalls = vi.mocked(stages.reads).mock.calls;

    expect({ base: baseCalls, reads: readsCalls }).toEqual({
      base: [[{ request: { kind: "none" } }]],
      reads: [[{ base: { measured: "no", base: { state: "not-given" } } }]],
    });
  });

  it("asks for no base when removing carried records, though hone.config.json names a target", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const stages = createHoldingStages({ records: [], run: CURRENT_ESLINT_RUN });
    vi.mocked(stages.settings).mockReturnValue({
      outcome: "ok",
      value: { ...SETTINGS, target: "origin/main" },
    });
    const commands = createRecordCommands({
      reach: () => ({
        stages,
        recordsSourceFor: () => ({
          read: vi.fn<RecordsSource["read"]>().mockReturnValue({ outcome: "ok", value: [] }),
        }),
      }),
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: UNUSED_RECORDS_EDITOR,
      settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
      settingsFile: settingsFile.value,
      settingsListEditor: { remove: vi.fn<SettingsListEditor["remove"]>() },
      projectCommand: PROJECT_COMMAND,
    });

    const removed = await commands.removeCarried({ written: [] });

    const baseCalls = vi.mocked(stages.base).mock.calls;

    expect({ removed, base: baseCalls }).toEqual({
      removed: { outcome: "ok", value: { changes: { write: [], remove: [] }, done: [] } },
      base: [[{ request: { kind: "none" } }]],
    });
  });

  it("refuses to remove carried records when the found tree's settings hold debt to its count, which needs a landing revision the upgrade has none of", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const stages: VersionTwoStages = {
      ...createHoldingStages({ records: [], run: CURRENT_ESLINT_RUN }),
      settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
        outcome: "ok",
        value: {
          ...SETTINGS,
          runSettings: {
            reportOutput: "actionable",
            assessment: { forfeiture: "no-new-findings" },
          },
        },
      }),
    };
    const commands = createRecordCommands({
      reach: () => ({
        stages,
        recordsSourceFor: () => ({
          read: vi.fn<RecordsSource["read"]>().mockReturnValue({ outcome: "ok", value: [] }),
        }),
      }),
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: UNUSED_RECORDS_EDITOR,
      ...UNEDITED_SETTINGS,
      settingsFile: settingsFile.value,
      projectCommand: PROJECT_COMMAND,
    });

    const removed = await commands.removeCarried({ written: [] });

    const engineCalls = vi.mocked(stages.engines).mock.calls;

    expect({ removed, engines: engineCalls }).toEqual({
      removed: {
        outcome: "failed",
        error: {
          kind: "run-failed",
          failure: { context: "settings", failure: { kind: "landing-revision-required" } },
        },
      },
      engines: [],
    });
  });

  it("refuses to remove carried records when one selected check holds debt to its count by its own override, though the settings forfeit this run", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const engines = vi.fn<VersionTwoStages["engines"]>();
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const stages: VersionTwoStages = {
      ...createHoldingStages({ records: [], run: CURRENT_ESLINT_RUN }),
      engines,
      settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
        outcome: "ok",
        value: createLoopSettings({ edition: edition.value, forfeiture: "no-new-findings" }),
      }),
    };
    const commands = createRecordCommands({
      reach: () => ({
        stages,
        recordsSourceFor: () => ({
          read: vi.fn<RecordsSource["read"]>().mockReturnValue({ outcome: "ok", value: [] }),
        }),
      }),
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: {
        documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>(),
        placeOfAddition: vi.fn<RecordsEditor["placeOfAddition"]>(),
        mapRepointingsToDocuments: vi.fn<RecordsEditor["mapRepointingsToDocuments"]>(),
        mapRecountsToDocuments: vi.fn<RecordsEditor["mapRecountsToDocuments"]>(),
        documentsWithRemoved: vi.fn<RecordsEditor["documentsWithRemoved"]>(),
        replaceEvidence: vi.fn<RecordsEditor["replaceEvidence"]>(),
      },
      ...UNEDITED_SETTINGS,
      settingsFile: settingsFile.value,
      projectCommand: PROJECT_COMMAND,
    });

    const removed = await commands.removeCarried({ written: [] });

    const engineCalls = engines.mock.calls;

    expect({ removed, engines: engineCalls }).toEqual({
      removed: {
        outcome: "failed",
        error: {
          kind: "run-failed",
          failure: { context: "settings", failure: { kind: "landing-revision-required" } },
        },
      },
      engines: [],
    });
  });

  it("refuses to judge carried records when the run leaves something unmeasured, reading no records", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("hone.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const read = vi.fn<RecordsSource["read"]>();
    const commands = createRecordCommands({
      reach: () => ({
        stages: createHoldingStages({
          records: [],
          run: {
            ...CURRENT_ESLINT_RUN,
            projection: "missing",
            projectionFile: projectionFile.value,
          },
        }),
        recordsSourceFor: () => ({ read, readAt: vi.fn<RecordsSource["readAt"]>() }),
      }),
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: {
        ...UNUSED_RECORDS_EDITOR,
        mapRecountsToDocuments: vi
          .fn<RecordsEditor["mapRecountsToDocuments"]>()
          .mockReturnValue({ outcome: "ok", value: [] }),
      },
      ...UNEDITED_SETTINGS,
      settingsFile: settingsFile.value,
      projectCommand: PROJECT_COMMAND,
    });

    const removed = await commands.removeCarried({ written: [] });

    const readCalls = read.mock.calls;

    expect({ removed, read: readCalls }).toEqual({
      removed: {
        outcome: "failed",
        error: {
          kind: "run-unmeasured",
          unmeasured: [
            {
              kind: "engine-not-run",
              engine: { name: "eslint" },
              projection: "missing",
              file: projectionFile.value,
            },
          ],
        },
      },
      read: [],
    });
  });

  it("gives the records edit prune-debt makes as files to write, without writing them, with both the debt it removed and the counts it lowered", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const paths = { ...RECORD_PATHS, recordsFile: "hone-records/debt.json" };
    assert(areRepoPaths(paths));
    const { recordsFolder, settingsFile, recordsFile, source } = paths;
    const debt: PlacedRecord = {
      place: { file: recordsFile, index: 0 },
      record: {
        kind: "debt",
        symptom: LOOP_KEYWORD,
        reach: { reaches: "whole-symptom" },
        file: source,
        holding: { held: "stated" },
      },
    };
    const documents = [{ file: recordsFile, document: { version: 2, records: [{}] } }];
    const commands = createRecordCommands({
      reach: () => ({
        stages: createHoldingStages({ records: [debt], run: CURRENT_ESLINT_RUN }),
        recordsSourceFor: () => ({ read: () => ({ outcome: "ok", value: documents }) }),
      }),
      repoRoot: repoRoot.value,
      recordsFolder,
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: {
        ...UNUSED_RECORDS_EDITOR,
        mapRecountsToDocuments: vi
          .fn<RecordsEditor["mapRecountsToDocuments"]>()
          .mockReturnValue({ outcome: "ok", value: [] }),
        documentsWithRemoved: vi
          .fn<RecordsEditor["documentsWithRemoved"]>()
          .mockReturnValue({ outcome: "ok", value: { write: [], remove: [recordsFile] } }),
      },
      ...UNEDITED_SETTINGS,
      settingsFile,
      projectCommand: PROJECT_COMMAND,
    });

    const pruned = await commands.pruneDebt({ written: [recordsFile] });

    expect(pruned).toEqual({
      outcome: "ok",
      value: {
        changes: { write: [], remove: [recordsFile] },
        done: {
          debts: {
            removed: [{ place: debt.place, debt: debt.record, reason: "credited-nothing" }],
            recounted: [],
          },
          records: [],
          excludes: [],
          fixtures: [],
        },
      },
    });
  });

  it("gives the settings edit prune-debt makes for an exclude entry matching no tracked file as a write to the settings file it is handed, without writing it", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");
    const excluded = createRepoPath("dist");
    assert(excluded.outcome === "ok");
    const stages = createHoldingStages({ records: [], run: CURRENT_ESLINT_RUN });
    vi.mocked(stages.tree).mockReturnValue({
      outcome: "ok",
      value: {
        tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
        nestedRepositories: [],
        unmatchedExcludes: [excluded.value],
        unmatchedFixtures: [],
        fixtureFiles: [],
      },
    });
    const settingsText: SettingsText = {
      read: vi.fn<SettingsText["read"]>().mockReturnValue({ outcome: "ok", value: "{}" }),
      write: vi.fn<SettingsText["write"]>(),
    };
    const commands = createRecordCommands({
      reach: () => ({
        stages,
        recordsSourceFor: () => ({
          read: vi.fn<RecordsSource["read"]>().mockReturnValue({ outcome: "ok", value: [] }),
          readAt: vi.fn<RecordsSource["readAt"]>(),
        }),
      }),
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: UNUSED_RECORDS_EDITOR,
      settingsText,
      settingsFile: settingsFile.value,
      settingsListEditor: {
        remove: vi.fn<SettingsListEditor["remove"]>().mockReturnValue('{ "exclude": [] }'),
      },
      projectCommand: PROJECT_COMMAND,
    });

    const pruned = await commands.pruneDebt({ written: [] });

    expect(pruned).toEqual({
      outcome: "ok",
      value: {
        changes: {
          write: [{ file: "config/hone.config.json", text: '{ "exclude": [] }' }],
          remove: [],
        },
        done: {
          debts: { removed: [], recounted: [] },
          records: [],
          excludes: ["dist"],
          fixtures: [],
        },
      },
    });
    expect(settingsText.write).not.toHaveBeenCalled();
  });

  it("refuses to record debt over a stale projection, naming the project command", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const projectionFile = createRepoPath("hone.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const commands = createRecordCommands({
      reach: () => ({
        stages: createHoldingStages({
          records: [],
          run: {
            ...CURRENT_ESLINT_RUN,
            projection: "out-of-date",
            projectionFile: projectionFile.value,
          },
        }),
        recordsSourceFor: vi.fn(),
      }),
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: {
        ...UNUSED_RECORDS_EDITOR,
        mapRecountsToDocuments: vi
          .fn<RecordsEditor["mapRecountsToDocuments"]>()
          .mockReturnValue({ outcome: "ok", value: [] }),
      },
      ...UNEDITED_SETTINGS,
      settingsFile: settingsFile.value,
      projectCommand: PROJECT_COMMAND,
    });

    const recorded = await commands.recordDebt({ written: [] });

    expect(recorded).toEqual({
      outcome: "failed",
      error: {
        kind: "run-failed",
        failure: {
          context: "projection",
          failure: {
            kind: "projection-stale",
            problem: {
              scope: "projection",
              engine: { name: "eslint" },
              state: "out-of-date",
              file: projectionFile.value,
            },
            projectCommand: PROJECT_COMMAND,
          },
        },
      },
    });
  });

  it("records the run's new debt in the records folder it is handed", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const loopFile = createRepoPath("src/loop.ts");
    assert(loopFile.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const measured: BoundCheckMeasurement = {
      check: LOOP_ADDRESS,
      file: loopFile.value,
      ruleSet: TOOL_RULE_SET,
    };
    const run: NamedEngineRun = {
      ...CURRENT_ESLINT_RUN,
      hits: [{ ...measured, anchor: { line: 1, column: 0 }, snippet: "for" }],
      measured: [measured],
    };
    const stages: VersionTwoStages = {
      ...createHoldingStages({ records: [], run }),
      settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
        outcome: "ok",
        value: createLoopSettings({ edition: edition.value }),
      }),
    };
    const recordsEditor: RecordsEditor = {
      ...UNUSED_RECORDS_EDITOR,
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValue({ outcome: "ok", value: [] }),
      mapRepointingsToDocuments: () => ({ outcome: "ok", value: [] }),
      mapRecountsToDocuments: () => ({ outcome: "ok", value: [] }),
    };
    const commands = createRecordCommands({
      reach: () => ({
        stages,
        recordsSourceFor: () => ({ read: () => ({ outcome: "ok", value: [] }) }),
      }),
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor,
      ...UNEDITED_SETTINGS,
      settingsFile: settingsFile.value,
      projectCommand: PROJECT_COMMAND,
    });

    await commands.recordDebt({ written: [] });

    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledExactlyOnceWith({
      documents: [],
      additions: [
        {
          file: "config/records/debt/loop-keyword.json",
          entry: { answers: "loop-keyword#for-statements", file: "src/loop.ts", findings: 1 },
        },
      ],
    });
  });
});
