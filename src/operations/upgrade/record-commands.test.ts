import { assert, describe, expect, it, vi } from "vitest";

import type { BaseReads } from "../../application/ports/base-reads.ts";
import type { NamedEngineRun } from "../../application/ports/engine/engine-run.ts";
import type { RecordsEditor } from "../../application/ports/records/records-editor.ts";
import type { RecordsSource } from "../../application/ports/records/records-source.ts";
import type { ExcludeEntriesEditor } from "../../application/ports/settings/exclude-entries-editor.ts";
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
import type {
  PlacedRecord,
  RecordsReading,
} from "../../domain/records/hone-records/hone-record.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../domain/rule-set/create-clause-address.ts";
import { createEdition } from "../../domain/rule-set/create-edition.ts";
import type { Edition } from "../../domain/rule-set/edition-types.ts";
import { DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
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
  clauses: [],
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
  nestedConfigurations: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
};

const UNEDITED_SETTINGS = {
  settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
  excludeEntriesEditor: { remove: vi.fn<ExcludeEntriesEditor["remove"]>() },
};

const UNUSED_RECORDS_EDITOR: RecordsEditor = {
  documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>(),
  placeOfAddition: vi.fn<RecordsEditor["placeOfAddition"]>(),
  documentsWithRepointed: vi.fn<RecordsEditor["documentsWithRepointed"]>(),
  mapRecountsToDocuments: vi.fn<RecordsEditor["mapRecountsToDocuments"]>(),
  replaceRecord: vi.fn<RecordsEditor["replaceRecord"]>(),
  documentsWithRemoved: vi.fn<RecordsEditor["documentsWithRemoved"]>(),
};

const AUTHORISED_LOCATIONS_FILE = "hone-records/authorised-locations/loop-keyword.json";

const DEBT_FILE = "hone-records/debt/loop-keyword.json";

const PROJECT_COMMAND = "hone project --repo /repo";

const LOOPS_CHECK = {
  name: "loops",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/loops.md",
  engines: [{ name: "walker" }],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const createOverriddenSettings = (request: {
  readonly edition: Edition;
  readonly check: Check;
}): NamedSettingsReading => ({
  ...SETTINGS,
  available: [request.check],
  selection: {
    ...SETTINGS.selection,
    selected: [
      {
        address: { ruleSet: TOOL_RULE_SET, check: "loop-keyword#loops" },
        check: request.check,
        exceptions: "allowed",
        binding: {
          address: "loop-keyword#loops",
          ruleSet: TOOL_RULE_SET,
          engine: "walker",
          edition: request.edition,
          anchor: { kind: "file" },
          pieceRoot: "/install/pieces",
          settings: {},
          checkSettings: {},
        },
        editions: {
          declared: [request.edition],
          default: request.edition,
          latest: request.edition,
        },
        forfeiture: "no-new-findings",
      },
    ],
  },
});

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
  tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
    outcome: "ok",
    value: {
      tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
      nestedRepositories: [],
      unmatchedExcludes: [],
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
  engines: [{ name: "walker" }],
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

const createLoopSettings = (edition: Edition): NamedSettingsReading => ({
  ...SETTINGS,
  content: LOOP_CONTENT,
  selection: {
    ...SETTINGS.selection,
    selected: [
      {
        address: { ruleSet: TOOL_RULE_SET, check: LOOP_ADDRESS },
        check: LOOP_CHECK,
        exceptions: "allowed",
        binding: {
          address: LOOP_ADDRESS,
          ruleSet: TOOL_RULE_SET,
          engine: "walker",
          pieceRoot: "/install/loop",
          settings: {},
          checkSettings: {},
          anchor: { kind: "file" },
          edition,
        },
        editions: { declared: [edition], default: edition, latest: edition },
      },
    ],
  },
});

const createLoopRun = (loopFile: RepoPath): NamedEngineRun => ({
  ...CURRENT_ESLINT_RUN,
  mechanism: "walker",
  projection: "none",
  hits: [
    {
      check: LOOP_ADDRESS,
      file: loopFile,
      ruleSet: TOOL_RULE_SET,
      anchor: { line: 1, column: 0 },
      snippet: "for",
    },
  ],
  coverage: { kind: "scoped", candidateFiles: [loopFile], inapplicable: [] },
  measured: [{ check: LOOP_ADDRESS, file: loopFile, ruleSet: TOOL_RULE_SET }],
});

const NO_RECORDS: RecordsReading = {
  records: [],
  refused: [],
  notes: [],
  base: { measured: "yes", placements: [] },
};

describe("createRecordCommands", () => {
  it("projects over the found tree of the files written, giving the projected files to write and remove", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const paths = everyOk({
      entries: ["hone-records", "hone.config.json", "hone.eslint.mjs", "hone.eslint.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, settingsFile, projection, staleProjection] = paths.value;
    const stages = createHoldingStages({ records: [], run: CURRENT_ESLINT_RUN });
    vi.mocked(stages.projections).mockResolvedValue({
      outcome: "ok",
      value: [
        { kind: "write", file: projection, text: "the projection" },
        { kind: "remove", file: staleProjection },
      ],
    });
    const reach = vi
      .fn<(request: { readonly written: readonly string[] }) => FoundTreeReach>()
      .mockReturnValue({ stages, recordsSourceFor: vi.fn() });
    const written = { written: [settingsFile] };
    const commands = createRecordCommands({
      reach,
      repoRoot: repoRoot.value,
      recordsFolder,
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: {
        ...UNUSED_RECORDS_EDITOR,
        mapRecountsToDocuments: vi
          .fn<RecordsEditor["mapRecountsToDocuments"]>()
          .mockReturnValue({ outcome: "ok", value: [] }),
      },
      ...UNEDITED_SETTINGS,
      settingsFile,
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
    const paths = everyOk({
      entries: ["hone-records", "hone.config.json", AUTHORISED_LOCATIONS_FILE, "src/a.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, settingsFile, recordsFile, source] = paths.value;
    const carried: PlacedRecord = {
      place: { file: recordsFile, index: 0 },
      record: {
        kind: "authorised-location",
        symptom: LOOP_KEYWORD,
        reach: { reaches: "one-check", check: { symptom: LOOP_KEYWORD, name: "loops" } },
        file: source,
        holding: {
          held: "carried",
          entry: {},
          lacks: ["case"],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
          binding: {},
        },
      },
    };
    const documents = [{ file: recordsFile, document: { version: 2, records: [{}] } }];
    const documentsWithRemoved = vi.fn<RecordsEditor["documentsWithRemoved"]>().mockReturnValue({
      outcome: "ok",
      value: { write: [{ file: recordsFile, document: { version: 2, records: [] } }], remove: [] },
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

  it("asks for no base when removing carried records, reading from the base left unmeasured", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const paths = everyOk({
      entries: ["hone-records", "hone.config.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, settingsFile] = paths.value;
    const stages = createHoldingStages({ records: [], run: CURRENT_ESLINT_RUN });
    const commands = createRecordCommands({
      reach: () => ({
        stages,
        recordsSourceFor: () => ({
          read: vi.fn<RecordsSource["read"]>().mockReturnValue({ outcome: "ok", value: [] }),
        }),
      }),
      repoRoot: repoRoot.value,
      recordsFolder,
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: UNUSED_RECORDS_EDITOR,
      settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
      settingsFile,
      excludeEntriesEditor: { remove: vi.fn<ExcludeEntriesEditor["remove"]>() },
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
    const paths = everyOk({
      entries: ["hone-records", "hone.config.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, settingsFile] = paths.value;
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
      recordsFolder,
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: UNUSED_RECORDS_EDITOR,
      settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
      settingsFile,
      excludeEntriesEditor: { remove: vi.fn<ExcludeEntriesEditor["remove"]>() },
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
    const paths = everyOk({
      entries: ["hone-records", "hone.config.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, settingsFile] = paths.value;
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
      recordsFolder,
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: UNUSED_RECORDS_EDITOR,
      ...UNEDITED_SETTINGS,
      settingsFile,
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
    const paths = everyOk({
      entries: ["hone-records", "hone.config.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, settingsFile] = paths.value;
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const engines = vi.fn<VersionTwoStages["engines"]>();
    const stages: VersionTwoStages = {
      ...createHoldingStages({ records: [], run: CURRENT_ESLINT_RUN }),
      engines,
      settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
        outcome: "ok",
        value: createOverriddenSettings({
          edition: edition.value,
          check: { ...LOOPS_CHECK, clause: loops.value },
        }),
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
      recordsFolder,
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: {
        documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>(),
        placeOfAddition: vi.fn<RecordsEditor["placeOfAddition"]>(),
        documentsWithRepointed: vi.fn<RecordsEditor["documentsWithRepointed"]>(),
        mapRecountsToDocuments: vi.fn<RecordsEditor["mapRecountsToDocuments"]>(),
        documentsWithRemoved: vi.fn<RecordsEditor["documentsWithRemoved"]>(),
        replaceRecord: vi.fn<RecordsEditor["replaceRecord"]>(),
      },
      ...UNEDITED_SETTINGS,
      settingsFile,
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
    const paths = everyOk({
      entries: ["hone-records", "hone.config.json", "hone.eslint.mjs"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, settingsFile, projectionFile] = paths.value;
    const read = vi.fn<RecordsSource["read"]>();
    const commands = createRecordCommands({
      reach: () => ({
        stages: createHoldingStages({
          records: [],
          run: {
            ...CURRENT_ESLINT_RUN,
            projection: "missing",
            projectionFile: projectionFile,
          },
        }),
        recordsSourceFor: () => ({ read, readAt: vi.fn<RecordsSource["readAt"]>() }),
      }),
      repoRoot: repoRoot.value,
      recordsFolder,
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: {
        ...UNUSED_RECORDS_EDITOR,
        mapRecountsToDocuments: vi
          .fn<RecordsEditor["mapRecountsToDocuments"]>()
          .mockReturnValue({ outcome: "ok", value: [] }),
      },
      ...UNEDITED_SETTINGS,
      settingsFile,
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
              file: projectionFile,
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
    const paths = everyOk({
      entries: ["hone-records", "hone.config.json", DEBT_FILE, "src/a.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, settingsFile, recordsFile, source] = paths.value;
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
            unraised: [],
          },
          records: [],
          excludes: [],
        },
      },
    });
  });

  it("gives the settings edit prune-debt makes for an exclude entry matching no tracked file as a write to the settings file it is handed, without writing it", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const paths = everyOk({
      entries: ["hone-records", "config/hone.config.json", "dist"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, settingsFile, excluded] = paths.value;
    const stages = createHoldingStages({ records: [], run: CURRENT_ESLINT_RUN });
    vi.mocked(stages.tree).mockReturnValue({
      outcome: "ok",
      value: {
        tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
        nestedRepositories: [],
        unmatchedExcludes: [excluded],
        fixtureFiles: [],
      },
    });
    const settingsText: SettingsText = {
      read: vi
        .fn<SettingsText["read"]>()
        .mockReturnValue({ outcome: "ok", value: '{ "exclude": ["dist"] }' }),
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
      recordsFolder,
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: UNUSED_RECORDS_EDITOR,
      settingsText,
      settingsFile,
      excludeEntriesEditor: {
        remove: vi.fn<ExcludeEntriesEditor["remove"]>().mockReturnValue('{ "exclude": [] }'),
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
          debts: { removed: [], recounted: [], unraised: [] },
          records: [],
          excludes: ["dist"],
        },
      },
    });
    expect(settingsText.write).not.toHaveBeenCalled();
  });

  it("refuses to record debt over a stale projection, naming the project command", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const paths = everyOk({
      entries: ["hone-records", "hone.config.json", "hone.eslint.mjs"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, settingsFile, projectionFile] = paths.value;
    const commands = createRecordCommands({
      reach: () => ({
        stages: createHoldingStages({
          records: [],
          run: {
            ...CURRENT_ESLINT_RUN,
            projection: "out-of-date",
            projectionFile: projectionFile,
          },
        }),
        recordsSourceFor: vi.fn(),
      }),
      repoRoot: repoRoot.value,
      recordsFolder,
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: {
        ...UNUSED_RECORDS_EDITOR,
        mapRecountsToDocuments: vi
          .fn<RecordsEditor["mapRecountsToDocuments"]>()
          .mockReturnValue({ outcome: "ok", value: [] }),
      },
      ...UNEDITED_SETTINGS,
      settingsFile,
      projectCommand: PROJECT_COMMAND,
    });

    const recorded = await commands.recordDebt({ written: [] });

    expect(recorded).toEqual({
      outcome: "failed",
      error: {
        kind: "run-failed",
        failure: {
          context: "shared",
          failure: {
            kind: "projection-stale",
            problem: {
              scope: "projection",
              engine: { name: "eslint" },
              state: "out-of-date",
              file: projectionFile,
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
    const paths = everyOk({
      entries: ["config/records", "hone.config.json", "src/loop.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, settingsFile, loopFile] = paths.value;
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const holding = createHoldingStages({ records: [], run: createLoopRun(loopFile) });
    const stages: VersionTwoStages = {
      ...holding,
      catalogue: () => ({ outcome: "ok", value: LOOP_CATALOGUE }),
      settings: () => ({ outcome: "ok", value: createLoopSettings(edition.value) }),
      tree: () => ({
        outcome: "ok",
        value: {
          tree: { tracked: [loopFile], unchecked: [], declaredConfigRoots: [] },
          nestedRepositories: [],
          unmatchedExcludes: [],
          fixtureFiles: [],
        },
      }),
    };
    const recordsEditor: RecordsEditor = {
      ...UNUSED_RECORDS_EDITOR,
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValue({ outcome: "ok", value: [] }),
      documentsWithRepointed: () => ({ outcome: "ok", value: [] }),
      mapRecountsToDocuments: () => ({ outcome: "ok", value: [] }),
    };
    const commands = createRecordCommands({
      reach: () => ({
        stages,
        recordsSourceFor: () => ({
          read: () => ({ outcome: "ok", value: [] }),
          readAt: vi.fn<RecordsSource["readAt"]>(),
        }),
      }),
      repoRoot: repoRoot.value,
      recordsFolder,
      recordsReader: { recordsReadingOf: () => ({ outcome: "ok", value: NO_RECORDS }) },
      recordsEditor,
      ...UNEDITED_SETTINGS,
      settingsFile,
      projectCommand: PROJECT_COMMAND,
    });

    await commands.recordDebt({ written: [] });
    const added = vi.mocked(recordsEditor.documentsWithAdded).mock.calls;

    expect(added).toMatchObject([
      [{ additions: [{ file: "config/records/debt/loop-keyword.json" }] }],
    ]);
  });
});
