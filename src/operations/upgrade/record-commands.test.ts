import { assert, describe, expect, it, vi } from "vitest";

import type { NamedEngineRun } from "../../application/ports/engine/engine-run.ts";
import type { RecordsEditor } from "../../application/ports/records/records-editor.ts";
import type { RecordsSource } from "../../application/ports/records/records-source.ts";
import type { ExcludeEntriesEditor } from "../../application/ports/settings/exclude-entries-editor.ts";
import type { SettingsText } from "../../application/ports/settings/settings-text.ts";
import type { NamedSettingsReading } from "../../application/run/settings/read-settings.ts";
import type { VersionTwoStages } from "../../application/run/version-two-run.ts";
import type {
  RecordKind,
  Symptom,
  SymptomCatalogue,
} from "../../domain/language-layer/symptom-catalogue.ts";
import type {
  AuthorisedLocation,
  PlacedRecord,
} from "../../domain/records/hone-records/hone-record.ts";
import { absoluteRootOf } from "../../domain/repository/absolute-root-of.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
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
  conventions: DEFAULT_CONVENTIONS,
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

const PROJECT_COMMAND = "hone project --repo /repo";

const DEBT_RECORDS_FILE = "hone-records/debt/loop-keyword.json";

const PROJECTION_FILE = "hone.eslint.mjs";

const CARRIED_LOOP_LOCATION = {
  kind: "authorised-location",
  symptom: LOOP_KEYWORD,
  reach: { reaches: "one-check", check: { symptom: LOOP_KEYWORD, name: "loops" } },
  holding: {
    held: "carried",
    entry: {},
    lacks: ["case"],
    standing: { judgement: "unjudged", cause: "base-not-measured" },
    binding: {},
  },
} satisfies Omit<AuthorisedLocation, "file">;

const stagesHolding = (request: {
  readonly records: readonly PlacedRecord[];
  readonly run: NamedEngineRun;
  readonly projection: RepoPath;
}): VersionTwoStages => ({
  catalogue: vi
    .fn<VersionTwoStages["catalogue"]>()
    .mockReturnValue({ outcome: "ok", value: CATALOGUE }),
  settings: vi
    .fn<VersionTwoStages["settings"]>()
    .mockReturnValue({ outcome: "ok", value: SETTINGS }),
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
    value: { tree: { tracked: [], declaredConfigRoots: [] }, unmatchedExcludes: [] },
  }),
  engines: vi
    .fn<VersionTwoStages["engines"]>()
    .mockResolvedValue({ outcome: "ok", value: [request.run] }),
  projections: vi.fn<VersionTwoStages["projections"]>().mockResolvedValue({
    outcome: "ok",
    value: [{ kind: "write", file: request.projection, text: "the projection" }],
  }),
  renamed: vi
    .fn<VersionTwoStages["renamed"]>()
    .mockReturnValue({ measured: "yes", renamed: new Map() }),
  touched: vi
    .fn<VersionTwoStages["touched"]>()
    .mockReturnValue({ measured: "yes", paths: new Set() }),
});

describe("createRecordCommands", () => {
  it("projects over the found tree of the files written, giving the projected files to write and remove", async () => {
    const paths = everyOk({
      entries: ["hone.eslint.mjs", "hone.eslint.ts", "hone.config.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [honeEslintMjs, honeEslintTs, honeConfigJson] = paths.value;
    const stages = stagesHolding({
      projection: honeEslintMjs,
      records: [],
      run: CURRENT_ESLINT_RUN,
    });
    vi.mocked(stages.projections).mockResolvedValue({
      outcome: "ok",
      value: [
        { kind: "write", file: honeEslintMjs, text: "the projection" },
        { kind: "remove", file: honeEslintTs },
      ],
    });
    const reach = vi
      .fn<(request: { readonly written: readonly string[] }) => FoundTreeReach>()
      .mockReturnValue({ stages, recordsSourceFor: vi.fn() });
    const written = { written: [honeConfigJson] };
    const commands = createRecordCommands({
      reach,
      repoRoot: absoluteRootOf("/repo"),
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: {
        documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>(),
        placeOfAddition: vi.fn<RecordsEditor["placeOfAddition"]>(),
        documentsWithRepointed: vi.fn<RecordsEditor["documentsWithRepointed"]>(),
        documentsWithRecounted: vi
          .fn<RecordsEditor["documentsWithRecounted"]>()
          .mockReturnValue({ outcome: "ok", value: [] }),
        replaceRecord: vi.fn<RecordsEditor["replaceRecord"]>(),
        documentsWithRemoved: vi.fn<RecordsEditor["documentsWithRemoved"]>(),
      },
      settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
      settingsFile: honeConfigJson,
      excludeEntriesEditor: { remove: vi.fn<ExcludeEntriesEditor["remove"]>() },
      projectCommand: PROJECT_COMMAND,
    });

    const projected = await commands.project(written);

    expect({ projected, reachedFor: reach.mock.calls }).toEqual({
      projected: {
        outcome: "ok",
        value: {
          write: [{ file: honeEslintMjs, text: "the projection" }],
          remove: [honeEslintTs],
        },
      },
      reachedFor: [[written]],
    });
  });

  it("removes each carried record in a written file that answers nothing, giving the edited records file to write", async () => {
    const paths = everyOk({
      entries: [
        "hone-records/authorised-locations/loop-keyword.json",
        "src/a.ts",
        PROJECTION_FILE,
        "hone.config.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFile, aTs, projection, honeConfigJson] = paths.value;
    const carried: PlacedRecord = {
      place: { file: recordsFile, index: 0 },
      record: { ...CARRIED_LOOP_LOCATION, file: aTs },
    };
    const documents = [{ file: recordsFile, document: { version: 2, records: [{}] } }];
    const read = vi
      .fn<RecordsSource["read"]>()
      .mockReturnValue({ outcome: "ok", value: documents });
    const documentsWithRemoved = vi.fn<RecordsEditor["documentsWithRemoved"]>().mockReturnValue({
      outcome: "ok",
      value: { write: [{ file: recordsFile, document: { version: 2, records: [] } }], remove: [] },
    });
    const commands = createRecordCommands({
      reach: () => ({
        stages: stagesHolding({ projection, records: [carried], run: CURRENT_ESLINT_RUN }),
        recordsSourceFor: () => ({ read, readAt: vi.fn<RecordsSource["readAt"]>() }),
      }),
      repoRoot: absoluteRootOf("/repo"),
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: {
        documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>(),
        placeOfAddition: vi.fn<RecordsEditor["placeOfAddition"]>(),
        documentsWithRepointed: vi.fn<RecordsEditor["documentsWithRepointed"]>(),
        documentsWithRecounted: vi.fn<RecordsEditor["documentsWithRecounted"]>(),
        replaceRecord: vi.fn<RecordsEditor["replaceRecord"]>(),
        documentsWithRemoved,
      },
      settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
      settingsFile: honeConfigJson,
      excludeEntriesEditor: { remove: vi.fn<ExcludeEntriesEditor["remove"]>() },
      projectCommand: PROJECT_COMMAND,
    });

    const removed = await commands.removeCarried({ written: [recordsFile] });

    expect({ removed, removedPlaces: documentsWithRemoved.mock.calls }).toEqual({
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

  it("refuses to judge carried records when the run leaves something unmeasured, reading no records", async () => {
    const paths = everyOk({
      entries: ["hone.eslint.mjs", "hone.config.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [honeEslintMjs, honeConfigJson] = paths.value;

    const read = vi.fn<RecordsSource["read"]>();
    const commands = createRecordCommands({
      reach: () => ({
        stages: stagesHolding({
          projection: honeEslintMjs,
          records: [],
          run: {
            ...CURRENT_ESLINT_RUN,
            projection: "missing",
            projectionFile: honeEslintMjs,
          },
        }),
        recordsSourceFor: () => ({ read, readAt: vi.fn<RecordsSource["readAt"]>() }),
      }),
      repoRoot: absoluteRootOf("/repo"),
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: {
        documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>(),
        placeOfAddition: vi.fn<RecordsEditor["placeOfAddition"]>(),
        documentsWithRepointed: vi.fn<RecordsEditor["documentsWithRepointed"]>(),
        documentsWithRecounted: vi
          .fn<RecordsEditor["documentsWithRecounted"]>()
          .mockReturnValue({ outcome: "ok", value: [] }),
        replaceRecord: vi.fn<RecordsEditor["replaceRecord"]>(),
        documentsWithRemoved: vi.fn<RecordsEditor["documentsWithRemoved"]>(),
      },
      settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
      settingsFile: honeConfigJson,
      excludeEntriesEditor: { remove: vi.fn<ExcludeEntriesEditor["remove"]>() },
      projectCommand: PROJECT_COMMAND,
    });

    const removed = await commands.removeCarried({ written: [] });

    expect({ removed, read: read.mock.calls }).toEqual({
      removed: {
        outcome: "failed",
        error: {
          kind: "run-unmeasured",
          unmeasured: [
            {
              kind: "engine-not-run",
              engine: { name: "eslint" },
              projection: "missing",
              file: honeEslintMjs,
            },
          ],
        },
      },
      read: [],
    });
  });

  it("gives the records edit prune-debt makes as files to write, without writing them, with both the debt it removed and the counts it lowered", async () => {
    const paths = everyOk({
      entries: [DEBT_RECORDS_FILE, "src/a.ts", PROJECTION_FILE, "hone.config.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFile, aTs, projection, honeConfigJson] = paths.value;
    const debt: PlacedRecord = {
      place: { file: recordsFile, index: 0 },
      record: {
        kind: "debt",
        symptom: LOOP_KEYWORD,
        reach: { reaches: "whole-symptom" },
        file: aTs,
        holding: { held: "stated" },
      },
    };
    const documents = [{ file: recordsFile, document: { version: 2, records: [{}] } }];
    const commands = createRecordCommands({
      reach: () => ({
        stages: stagesHolding({ projection, records: [debt], run: CURRENT_ESLINT_RUN }),
        recordsSourceFor: () => ({
          read: vi.fn<RecordsSource["read"]>().mockReturnValue({ outcome: "ok", value: documents }),
          readAt: vi.fn<RecordsSource["readAt"]>(),
        }),
      }),
      repoRoot: absoluteRootOf("/repo"),
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: {
        documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>(),
        placeOfAddition: vi.fn<RecordsEditor["placeOfAddition"]>(),
        documentsWithRepointed: vi.fn<RecordsEditor["documentsWithRepointed"]>(),
        documentsWithRecounted: vi
          .fn<RecordsEditor["documentsWithRecounted"]>()
          .mockReturnValue({ outcome: "ok", value: [] }),
        replaceRecord: vi.fn<RecordsEditor["replaceRecord"]>(),
        documentsWithRemoved: vi
          .fn<RecordsEditor["documentsWithRemoved"]>()
          .mockReturnValue({ outcome: "ok", value: { write: [], remove: [recordsFile] } }),
      },
      settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
      settingsFile: honeConfigJson,
      excludeEntriesEditor: { remove: vi.fn<ExcludeEntriesEditor["remove"]>() },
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
        },
      },
    });
  });

  it("gives the settings edit prune-debt makes for an exclude entry matching no tracked file as a write to the settings file it is handed, without writing it", async () => {
    const paths = everyOk({
      entries: ["dist", "config/hone.config.json", PROJECTION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [dist, honeConfigJson, projection] = paths.value;
    const stages = stagesHolding({ projection, records: [], run: CURRENT_ESLINT_RUN });
    vi.mocked(stages.tree).mockReturnValue({
      outcome: "ok",
      value: {
        tree: { tracked: [], declaredConfigRoots: [] },
        unmatchedExcludes: [dist],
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
      repoRoot: absoluteRootOf("/repo"),
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: {
        documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>(),
        placeOfAddition: vi.fn<RecordsEditor["placeOfAddition"]>(),
        documentsWithRepointed: vi.fn<RecordsEditor["documentsWithRepointed"]>(),
        replaceRecord: vi.fn<RecordsEditor["replaceRecord"]>(),
        documentsWithRemoved: vi.fn<RecordsEditor["documentsWithRemoved"]>(),
        documentsWithRecounted: vi.fn<RecordsEditor["documentsWithRecounted"]>(),
      },
      settingsText,
      settingsFile: honeConfigJson,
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
          write: [{ file: honeConfigJson, text: '{ "exclude": [] }' }],
          remove: [],
        },
        done: {
          debts: { removed: [], recounted: [] },
          records: [],
          excludes: [dist],
        },
      },
    });
    expect(settingsText.write).not.toHaveBeenCalled();
  });

  it("refuses to record debt over a stale projection, naming the project command", async () => {
    const paths = everyOk({
      entries: ["hone.eslint.mjs", "hone.config.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [honeEslintMjs, honeConfigJson] = paths.value;

    const commands = createRecordCommands({
      reach: () => ({
        stages: stagesHolding({
          projection: honeEslintMjs,
          records: [],
          run: {
            ...CURRENT_ESLINT_RUN,
            projection: "out-of-date",
            projectionFile: honeEslintMjs,
          },
        }),
        recordsSourceFor: vi.fn(),
      }),
      repoRoot: absoluteRootOf("/repo"),
      recordsReader: { recordsReadingOf: vi.fn() },
      recordsEditor: {
        documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>(),
        placeOfAddition: vi.fn<RecordsEditor["placeOfAddition"]>(),
        documentsWithRepointed: vi.fn<RecordsEditor["documentsWithRepointed"]>(),
        documentsWithRecounted: vi
          .fn<RecordsEditor["documentsWithRecounted"]>()
          .mockReturnValue({ outcome: "ok", value: [] }),
        replaceRecord: vi.fn<RecordsEditor["replaceRecord"]>(),
        documentsWithRemoved: vi.fn<RecordsEditor["documentsWithRemoved"]>(),
      },
      settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
      settingsFile: honeConfigJson,
      excludeEntriesEditor: { remove: vi.fn<ExcludeEntriesEditor["remove"]>() },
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
              file: honeEslintMjs,
            },
            projectCommand: PROJECT_COMMAND,
          },
        },
      },
    });
  });
});
