import { assert, describe, expect, it, vi } from "vitest";

import type { AuthoriseRequest } from "../application/ports/authorising.ts";
import type { BaseReads } from "../application/ports/base-reads.ts";
import type { NamedEngineRun } from "../application/ports/engine/engine-run.ts";
import type { HeldRecords } from "../application/ports/records/records-source.ts";
import type { RecordsStore, RecordsStoreOf } from "../application/ports/records/records-store.ts";
import type { WrittenRecordsEdit } from "../application/ports/records/written-records.ts";
import type { SettingsListEditor } from "../application/ports/settings/settings-list-editor.ts";
import type { SettingsText } from "../application/ports/settings/settings-text.ts";
import type { NamedSettingsReading } from "../application/run/settings/read-settings.ts";
import type { ToolRuleContent } from "../application/run/tool-catalogue.ts";
import type { VersionTwoStages } from "../application/run/version-two-run.ts";
import { createRuleContent } from "../domain/language-layer/rule-content.ts";
import { createToolRuleSetInEffect } from "../domain/language-layer/rule-sets-in-effect.ts";
import type {
  Check,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../domain/language-layer/symptom-catalogue.ts";
import type {
  Debt,
  RecordPlace,
  RecordsReading,
} from "../domain/records/hone-records/hone-record.ts";
import type { RecordsDocument } from "../domain/records/hone-records/records-edit.ts";
import type { RunLoadFailure } from "../domain/report/run-load-failure.ts";
import type { AbsolutePath } from "../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../domain/repository/absolute-path.ts";
import { createCommit } from "../domain/repository/commit.ts";
import type { UnmatchedFixture } from "../domain/repository/fixture-files.ts";
import type { RepoPath } from "../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../domain/repository/repo-path.ts";
import { areRepoPaths } from "../domain/repository/repo-paths.ts";
import type { ResolvedBase } from "../domain/repository/resolved-base.ts";
import { createEdition } from "../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../domain/rule-set/create-rule-set-name.ts";
import type { Edition } from "../domain/rule-set/edition-types.ts";
import { TOOL_RULE_SET } from "../domain/rule-set/rule-set-facts.ts";
import type { CheckBinding } from "../domain/runner/check-binding.ts";
import type { BoundCheckMeasurement } from "../domain/runner/check-observations.ts";
import { DEFAULT_CONVENTIONS } from "../domain/settings/conventions.ts";
import {
  type RecordsSourceFor,
  type VersionTwoRecordInput,
  runVersionTwoAuthorise,
  runVersionTwoPruneDebt,
  runVersionTwoRecordDebt,
} from "./version-two-record-commands.ts";

const AUTHORISING = {
  answers: { ruleSet: "hone", name: "team-casts#any-cast" },
  case: "a cast at a boundary",
  owes: "the boundary type",
  whys: [],
  rootCause: "the boundary is untyped",
  rootEvidence: "src/a.ts",
  readback: "the cast stays",
  owner: "platform",
} satisfies Omit<AuthoriseRequest, "file">;

const PROJECT_COMMAND = "node /tool/hone.js project --repo /repo";

const SETTINGS_ABSENT: RunLoadFailure = {
  context: "settings",
  failure: { kind: "config-absent", repo: "/repo" },
};

const REPO_ROOT = "/repo";

const createCatalogueFailingInput = (request: {
  readonly repoRoot: AbsolutePath;
  readonly recordsFolder: RepoPath;
}): VersionTwoRecordInput => ({
  stages: {
    catalogue: vi
      .fn<VersionTwoStages["catalogue"]>()
      .mockReturnValue({ outcome: "failed", error: SETTINGS_ABSENT }),
    settings: vi.fn<VersionTwoStages["settings"]>(),
    base: vi
      .fn<VersionTwoStages["base"]>()
      .mockReturnValue({ outcome: "ok", value: { measured: "no", base: { state: "not-given" } } }),
    reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue({
      records: vi.fn<BaseReads["records"]>(),
      renamed: vi.fn<BaseReads["renamed"]>(),
      changes: vi.fn<BaseReads["changes"]>(),
      comparability: vi.fn<BaseReads["comparability"]>(),
      changedFiles: vi.fn<BaseReads["changedFiles"]>(),
      vendoredChanges: vi.fn<BaseReads["vendoredChanges"]>(),
      landing: vi.fn<BaseReads["landing"]>().mockResolvedValue([]),
    }),
    records: vi.fn<VersionTwoStages["records"]>(),
    notInGit: () => [],
    tree: vi.fn<VersionTwoStages["tree"]>(),
    engines: vi.fn<VersionTwoStages["engines"]>(),
    projections: vi.fn<VersionTwoStages["projections"]>(),
    renamed: vi
      .fn<VersionTwoStages["renamed"]>()
      .mockReturnValue({ measured: "yes", renamed: new Map() }),
    touched: vi.fn<VersionTwoStages["touched"]>(),
  },
  repoRoot: request.repoRoot,
  recordsFolder: request.recordsFolder,
  requested: { kind: "given", base: { kind: "none" } },
  recordsSourceFor: vi.fn<RecordsSourceFor>(),
  recordsStoreOf: vi.fn<RecordsStoreOf>(),
});

describe("runVersionTwoRecordDebt", () => {
  it("gives the run's load failure and opens no records store", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const input = createCatalogueFailingInput({
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
    });

    const recorded = await runVersionTwoRecordDebt({
      ...input,
      leave: [],
      projectCommand: PROJECT_COMMAND,
    });

    expect(recorded).toEqual({
      outcome: "failed",
      error: SETTINGS_ABSENT,
    });
    expect(input.recordsStoreOf).not.toHaveBeenCalled();
  });
});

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

const createOutOfDateRun = (projectionFile: RepoPath): NamedEngineRun => ({
  engine: "eslint",
  hits: [],
  nativeExceptions: [],
  coverableKinds: [],
  projection: "out-of-date",
  projectionFile,
  coverage: { kind: "scoped", candidateFiles: [], inapplicable: [] },
  comparedOutputs: [],
  slices: [],
  measured: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
});

const PROJECTION_SETTINGS: NamedSettingsReading = {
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
  eslintProjectionKind: "ts",
  target: undefined,
  conventions: DEFAULT_CONVENTIONS,
  content: CONTENT,
  notes: [],
};

const BASE_READS: BaseReads = {
  records: vi.fn<BaseReads["records"]>(),
  renamed: vi.fn<BaseReads["renamed"]>(),
  changes: vi.fn<BaseReads["changes"]>(),
  comparability: vi.fn<BaseReads["comparability"]>(),
  changedFiles: vi.fn<BaseReads["changedFiles"]>(),
  vendoredChanges: vi.fn<BaseReads["vendoredChanges"]>(),
  landing: vi.fn<BaseReads["landing"]>().mockResolvedValue([]),
};

const NO_RECORDS_READING: RecordsReading = {
  records: [],
  refused: [],
  notes: [],
  base: { measured: "yes", placements: [] },
};

const createOutOfDateProjectionInput = (request: {
  readonly repoRoot: AbsolutePath;
  readonly recordsFolder: RepoPath;
  readonly projectionFile: RepoPath;
}): VersionTwoRecordInput => ({
  ...createCatalogueFailingInput(request),
  stages: {
    catalogue: vi.fn<VersionTwoStages["catalogue"]>().mockReturnValue({
      outcome: "ok",
      value: {
        tool: createToolRuleSetInEffect({ tool: CATALOGUE }),
        createRuleContent: vi.fn<ToolRuleContent["createRuleContent"]>(),
      },
    }),
    settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
      outcome: "ok",
      value: PROJECTION_SETTINGS,
    }),
    base: vi
      .fn<VersionTwoStages["base"]>()
      .mockReturnValue({ outcome: "ok", value: { measured: "no", base: { state: "not-given" } } }),
    reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue({
      records: vi.fn<BaseReads["records"]>(),
      renamed: vi.fn<BaseReads["renamed"]>(),
      changes: vi.fn<BaseReads["changes"]>(),
      comparability: vi.fn<BaseReads["comparability"]>(),
      changedFiles: vi.fn<BaseReads["changedFiles"]>(),
      vendoredChanges: vi.fn<BaseReads["vendoredChanges"]>(),
      landing: vi.fn<BaseReads["landing"]>().mockResolvedValue([]),
    }),
    records: vi
      .fn<VersionTwoStages["records"]>()
      .mockReturnValue({ outcome: "ok", value: NO_RECORDS_READING }),
    notInGit: () => [],
    tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
      outcome: "ok",
      value: {
        tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
        nestedRepositories: [],
        unmatchedExcludes: [],
        unmatchedFixtures: [],
        fixtureFiles: [],
        vendoredFiles: [],
      },
    }),
    engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
      outcome: "ok",
      value: [createOutOfDateRun(request.projectionFile)],
    }),
    projections: vi.fn<VersionTwoStages["projections"]>(),
    renamed: vi
      .fn<VersionTwoStages["renamed"]>()
      .mockReturnValue({ measured: "yes", renamed: new Map() }),
    touched: vi.fn<VersionTwoStages["touched"]>().mockReturnValue({
      measured: "yes",
      paths: new Set(),
    }),
  },
});

const PLUGIN_NOT_INSTALLED: RunLoadFailure = {
  context: "engines",
  failure: {
    kind: "engine-failed",
    engine: "eslint",
    failures: [
      {
        kind: "toolchain-unavailable",
        peers: [
          {
            packageName: "@typescript-eslint/eslint-plugin",
            peer: "optional",
            supported: "^8.58.0",
            found: { state: "not-installed" },
          },
        ],
      },
    ],
  },
};

const createPluginMissingInput = (request: {
  readonly repoRoot: AbsolutePath;
  readonly recordsFolder: RepoPath;
  readonly projectionFile: RepoPath;
}): VersionTwoRecordInput => {
  const input = createOutOfDateProjectionInput(request);
  return {
    ...input,
    stages: {
      ...input.stages,
      engines: vi
        .fn<VersionTwoStages["engines"]>()
        .mockResolvedValue({ outcome: "failed", error: PLUGIN_NOT_INSTALLED }),
    },
  };
};

const CLAIMED_TYPE: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "claimed-type",
  title: "Claimed type",
  seen: "A cast.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const CAST_CHECK: Check = {
  name: "cast-expressions",
  symptom: CLAIMED_TYPE,
  page: "claimed-type/cast-expressions.md",
  engines: [{ name: "walker" }],
  forms: [],
  findingSpecifics: [],
};

const BASKET = "src/basket.ts";

const MOVED_BASKET = "src/basket/basket.ts";

const DEBT_FILE = "hone-records/debt/claimed-type.json";

const PROJECTION_FILE = "hone.eslint.ts";

const RECORDS_FOLDER = "hone-records";

const RENAME_PATHS = {
  basket: BASKET,
  movedBasket: MOVED_BASKET,
  debtFile: DEBT_FILE,
  projectionFile: PROJECTION_FILE,
  recordsFolder: RECORDS_FOLDER,
};

const createDebtOnBasket = (request: {
  readonly debtFile: RepoPath;
  readonly basket: RepoPath;
}): { readonly place: RecordPlace; readonly record: Debt } => ({
  place: { file: request.debtFile, index: 0 },
  record: {
    kind: "debt",
    symptom: CLAIMED_TYPE,
    reach: { reaches: "one-check", check: CAST_CHECK },
    file: request.basket,
    holding: { held: "stated" },
  },
});

const createCountedDebt = (request: {
  readonly debtFile: RepoPath;
  readonly site: RepoPath;
  readonly findings: number;
}): { readonly place: RecordPlace; readonly record: Debt } => {
  const debt = createDebtOnBasket({ debtFile: request.debtFile, basket: request.site });
  return { ...debt, record: { ...debt.record, findings: request.findings } };
};

const CAST_ADDRESS = "claimed-type#cast-expressions";

const createMovedCast = (movedBasket: RepoPath): BoundCheckMeasurement => ({
  check: CAST_ADDRESS,
  file: movedBasket,
  ruleSet: TOOL_RULE_SET,
});

const createFileWideLandingReads = (movedBasket: RepoPath): BaseReads => ({
  records: vi.fn<BaseReads["records"]>(),
  renamed: vi.fn<BaseReads["renamed"]>(),
  changes: vi.fn<BaseReads["changes"]>(),
  comparability: vi.fn<BaseReads["comparability"]>(),
  changedFiles: vi.fn<BaseReads["changedFiles"]>(),
  vendoredChanges: vi.fn<BaseReads["vendoredChanges"]>(),
  landing: () =>
    Promise.resolve([{ ...createMovedCast(movedBasket), ruleSet: "hone", landing: "file-wide" }]),
});

const createCastInMovedBasketRun = (movedBasket: RepoPath): NamedEngineRun => ({
  engine: "walker",
  hits: [
    {
      ...createMovedCast(movedBasket),
      ruleSet: TOOL_RULE_SET,
      anchor: { line: 3, column: 0 },
      snippet: "as Basket",
    },
  ],
  nativeExceptions: [],
  coverableKinds: [],
  projection: "none",
  coverage: { kind: "scoped", candidateFiles: [movedBasket], inapplicable: [] },
  comparedOutputs: [],
  slices: [],
  measured: [createMovedCast(movedBasket)],
  unprojectedFolders: [],
  misnamedRuleIds: [],
});

const createHeldDocuments = (debtFile: RepoPath): readonly RecordsDocument[] => [
  { file: debtFile, entries: [{ kind: "read", place: { file: debtFile, index: 0 } }] },
];

const WRITTEN_EDIT: WrittenRecordsEdit = { write: [], remove: [] };

const createHeld = (request: {
  readonly debtFile: RepoPath;
  readonly mapEditToWritten: HeldRecords["mapEditToWritten"];
}): HeldRecords => ({
  documents: createHeldDocuments(request.debtFile),
  mapDocumentsToReading: vi.fn<HeldRecords["mapDocumentsToReading"]>(),
  mapEditToWritten: request.mapEditToWritten,
});

const CAST_WALKER_BINDING = {
  address: CAST_ADDRESS,
  ruleSet: TOOL_RULE_SET,
  engine: "walker",
  pieceRoot: "/install/cast",
  settings: {},
  settingValues: {},
  anchor: { kind: "file" },
} satisfies Omit<CheckBinding, "edition">;

const RENAME_CATALOGUE: SymptomCatalogue = {
  ...CATALOGUE,
  symptoms: [CLAIMED_TYPE],
  checks: [CAST_CHECK],
};

const RENAME_CONTENT = createRuleContent({
  catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: RENAME_CATALOGUE }],
});

const createRenameSettings = (edition: Edition): NamedSettingsReading => ({
  ...PROJECTION_SETTINGS,
  content: RENAME_CONTENT,
  selection: {
    ...PROJECTION_SETTINGS.selection,
    selected: [
      {
        address: { ruleSet: TOOL_RULE_SET, check: CAST_ADDRESS },
        exceptions: "allowed",
        binding: { ...CAST_WALKER_BINDING, edition },
        editions: { declared: [edition], default: edition, latest: edition },
      },
    ],
  },
});

const createRenameRecords = (request: {
  readonly basket: RepoPath;
  readonly debtFile: RepoPath;
}): RecordsReading => {
  const debtOnBasket = createDebtOnBasket(request);
  return {
    records: [debtOnBasket],
    refused: [],
    notes: [],
    base: { measured: "yes", placements: [debtOnBasket] },
  };
};

const createRenameAnsweringInput = (request: {
  readonly edition: Edition;
  readonly repoRoot: AbsolutePath;
  readonly paths: {
    readonly basket: RepoPath;
    readonly movedBasket: RepoPath;
    readonly debtFile: RepoPath;
    readonly projectionFile: RepoPath;
    readonly recordsFolder: RepoPath;
  };
}): VersionTwoRecordInput => {
  const { basket, movedBasket, debtFile, projectionFile, recordsFolder } = request.paths;
  const held = createHeld({
    debtFile,
    mapEditToWritten: vi
      .fn<HeldRecords["mapEditToWritten"]>()
      .mockReturnValue({ outcome: "ok", value: WRITTEN_EDIT }),
  });
  const input = createOutOfDateProjectionInput({ ...request, projectionFile, recordsFolder });
  return {
    ...input,
    stages: {
      ...input.stages,
      catalogue: vi.fn<VersionTwoStages["catalogue"]>().mockReturnValue({
        outcome: "ok",
        value: {
          tool: createToolRuleSetInEffect({ tool: RENAME_CATALOGUE }),
          createRuleContent: vi.fn<ToolRuleContent["createRuleContent"]>(),
        },
      }),
      settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
        outcome: "ok",
        value: createRenameSettings(request.edition),
      }),
      tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
        outcome: "ok",
        value: {
          tree: { tracked: [movedBasket], unchecked: [], declaredConfigRoots: [] },
          nestedRepositories: [],
          unmatchedExcludes: [],
          unmatchedFixtures: [],
          fixtureFiles: [],
          vendoredFiles: [],
        },
      }),
      records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({
        outcome: "ok",
        value: createRenameRecords({ basket, debtFile }),
      }),
      engines: vi
        .fn<VersionTwoStages["engines"]>()
        .mockResolvedValue({ outcome: "ok", value: [createCastInMovedBasketRun(movedBasket)] }),
      renamed: vi.fn<VersionTwoStages["renamed"]>().mockReturnValue({
        measured: "yes",
        renamed: new Map([[movedBasket, { basePath: basket, content: "unchanged" }]]),
      }),
    },
    recordsSourceFor: vi.fn<RecordsSourceFor>().mockReturnValue({
      read: vi.fn().mockReturnValue({ outcome: "ok", value: held }),
    }),
    recordsStoreOf: vi
      .fn<RecordsStoreOf>()
      .mockReturnValue({ apply: vi.fn().mockReturnValue({ outcome: "ok", value: undefined }) }),
  };
};

const createRenameRun = (
  request: Parameters<typeof createRenameAnsweringInput>[0] & {
    readonly mapEditToWritten: HeldRecords["mapEditToWritten"];
  },
) => {
  const input = createRenameAnsweringInput(request);
  const held = createHeld({
    debtFile: request.paths.debtFile,
    mapEditToWritten: request.mapEditToWritten,
  });
  const apply = vi.fn<RecordsStore["apply"]>().mockReturnValue({ outcome: "ok", value: undefined });
  return {
    held,
    apply,
    request: {
      ...input,
      recordsSourceFor: vi
        .fn<RecordsSourceFor>()
        .mockReturnValue({ read: () => ({ outcome: "ok", value: held }) }),
      recordsStoreOf: () => ({ apply }),
      leave: [],
      projectCommand: PROJECT_COMMAND,
    },
  };
};

describe("runVersionTwoRecordDebt, debt the run answers across a rename", () => {
  it("edits the debt held at the base path to the renamed path and the count it was missing", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(areRepoPaths(RENAME_PATHS));
    const mapEditToWritten = vi
      .fn<HeldRecords["mapEditToWritten"]>()
      .mockReturnValue({ outcome: "ok", value: WRITTEN_EDIT });
    const { request } = createRenameRun({
      repoRoot: repoRoot.value,
      edition: firstEdition.value,
      paths: RENAME_PATHS,
      mapEditToWritten,
    });

    await runVersionTwoRecordDebt(request);
    const edited = mapEditToWritten.mock.calls;

    expect(edited).toEqual([
      [
        {
          edit: {
            write: [
              {
                file: DEBT_FILE,
                entries: [
                  {
                    kind: "read",
                    place: { file: DEBT_FILE, index: 0 },
                    file: MOVED_BASKET,
                    findings: 1,
                  },
                ],
              },
            ],
            remove: [],
            removed: [],
          },
        },
      ],
    ]);
  });

  it("hands the store the edit as the held records write it", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(areRepoPaths(RENAME_PATHS));
    const written: WrittenRecordsEdit = { write: [], remove: [] };
    const mapEditToWritten = vi
      .fn<HeldRecords["mapEditToWritten"]>()
      .mockReturnValue({ outcome: "ok", value: written });
    const { request, apply } = createRenameRun({
      repoRoot: repoRoot.value,
      edition: firstEdition.value,
      paths: RENAME_PATHS,
      mapEditToWritten,
    });

    await runVersionTwoRecordDebt(request);
    const applied = apply.mock.calls;

    expect(applied).toEqual([[{ edit: written }]]);
  });

  it("gives back the repointing and the recount, recording nothing and reading no records past the run's", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(areRepoPaths(RENAME_PATHS));
    const mapEditToWritten = vi
      .fn<HeldRecords["mapEditToWritten"]>()
      .mockReturnValue({ outcome: "ok", value: WRITTEN_EDIT });
    const { request, held } = createRenameRun({
      repoRoot: repoRoot.value,
      edition: firstEdition.value,
      paths: RENAME_PATHS,
      mapEditToWritten,
    });
    const moved = createDebtOnBasket({
      debtFile: RENAME_PATHS.debtFile,
      basket: RENAME_PATHS.movedBasket,
    });

    const recorded = await runVersionTwoRecordDebt(request);
    const read = vi.mocked(held.mapDocumentsToReading).mock.calls;

    expect({ recorded, read }).toEqual({
      recorded: {
        outcome: "ok",
        value: {
          base: { measured: "no", base: { state: "not-given" } },
          outcomes: [],
          moved: [{ place: { file: DEBT_FILE, index: 0 }, file: MOVED_BASKET }],
          increased: [],
          recounted: [{ place: moved.place, debt: moved.record, findings: 1 }],
        },
      },
      read: [],
    });
  });
});

const createCountedReading = (counted: {
  readonly place: RecordPlace;
  readonly record: Debt;
}): RecordsReading => ({
  ...NO_RECORDS_READING,
  records: [counted],
  base: { measured: "yes", placements: [counted] },
});

const createLoweringRun = (request: Parameters<typeof createRenameRun>[0]) => {
  const run = createRenameRun(request);
  const counted = createCountedDebt({
    debtFile: request.paths.debtFile,
    site: request.paths.movedBasket,
    findings: 3,
  });
  const stages: VersionTwoStages = {
    ...run.request.stages,
    records: () => ({ outcome: "ok", value: createCountedReading(counted) }),
    renamed: () => ({ measured: "yes", renamed: new Map() }),
  };
  return { counted, request: { ...run.request, stages } };
};

describe("runVersionTwoRecordDebt, debt the run answers fewer findings with", () => {
  it("gives back the miscounted debt lowered, recording nothing", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(areRepoPaths(RENAME_PATHS));
    const mapEditToWritten = vi
      .fn<HeldRecords["mapEditToWritten"]>()
      .mockReturnValue({ outcome: "ok", value: WRITTEN_EDIT });
    const { request, counted } = createLoweringRun({
      repoRoot: repoRoot.value,
      edition: firstEdition.value,
      paths: RENAME_PATHS,
      mapEditToWritten,
    });

    const recorded = await runVersionTwoRecordDebt(request);

    expect(recorded).toEqual({
      outcome: "ok",
      value: {
        base: { measured: "no", base: { state: "not-given" } },
        outcomes: [],
        moved: [],
        recounted: [{ place: counted.place, debt: counted.record, findings: 1 }],
        increased: [],
      },
    });
  });

  it("edits only the miscounted debt's count, adding no record", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(areRepoPaths(RENAME_PATHS));
    const mapEditToWritten = vi
      .fn<HeldRecords["mapEditToWritten"]>()
      .mockReturnValue({ outcome: "ok", value: WRITTEN_EDIT });
    const { request } = createLoweringRun({
      repoRoot: repoRoot.value,
      edition: firstEdition.value,
      paths: RENAME_PATHS,
      mapEditToWritten,
    });

    await runVersionTwoRecordDebt(request);
    const edited = mapEditToWritten.mock.calls;

    expect(edited).toEqual([
      [
        {
          edit: {
            write: [
              {
                file: DEBT_FILE,
                entries: [{ kind: "read", place: { file: DEBT_FILE, index: 0 }, findings: 1 }],
              },
            ],
            remove: [],
            removed: [],
          },
        },
      ],
    ]);
  });
});

describe("runVersionTwoPruneDebt, debt the run answers fewer findings with", () => {
  it("recounts the debt against the run's touched set, removing nothing", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(areRepoPaths(RENAME_PATHS));
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      paths: RENAME_PATHS,
    });
    const counted = createCountedDebt({
      debtFile: RENAME_PATHS.debtFile,
      site: RENAME_PATHS.movedBasket,
      findings: 3,
    });
    const countedReading = createCountedReading(counted);

    const pruned = await runVersionTwoPruneDebt({
      ...input,
      stages: {
        ...input.stages,
        records: () => ({ outcome: "ok", value: countedReading }),
        renamed: () => ({ measured: "yes", renamed: new Map() }),
      },
      forfeiture: undefined,
      projectCommand: PROJECT_COMMAND,
      settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
      settingsListEditor: { remove: vi.fn<SettingsListEditor["remove"]>() },
    });

    expect(pruned).toEqual({
      outcome: "ok",
      value: {
        base: { measured: "no", base: { state: "not-given" } },
        debts: {
          removed: [],
          recounted: [{ place: counted.place, debt: counted.record, findings: 1 }],
        },
        records: [],
        excludes: [],
        fixtures: [],
        settingsFile: { written: "written" },
      },
    });
  });
});

describe("runVersionTwoRecordDebt, against a given base", () => {
  it("resolves the base it is given, follows renames from it and measures the touched set from it", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");
    assert(areRepoPaths(RENAME_PATHS));
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      paths: RENAME_PATHS,
    });
    const base: ResolvedBase = { measured: "yes", commit: commit.value, provenance: "in-history" };
    const stages: VersionTwoStages = {
      ...input.stages,
      base: vi.fn<VersionTwoStages["base"]>().mockReturnValue({ outcome: "ok", value: base }),
      reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue(BASE_READS),
      touched: vi
        .fn<VersionTwoStages["touched"]>()
        .mockReturnValue({ measured: "yes", paths: new Set() }),
    };

    await runVersionTwoRecordDebt({
      ...input,
      stages,
      requested: { kind: "given", base: { kind: "commit", revision: "origin/main" } },
      leave: [],
      projectCommand: PROJECT_COMMAND,
    });
    const measuredCall = vi.mocked(stages.touched).mock.calls[0];
    assert.isDefined(measuredCall);
    const [measured] = measuredCall;
    const baseCalls = vi.mocked(stages.base).mock.calls;
    const readsCalls = vi.mocked(stages.reads).mock.calls;
    const renamedCalls = vi.mocked(stages.renamed).mock.calls;

    expect({
      base: baseCalls,
      reads: readsCalls,
      renamed: renamedCalls,
      changes: measured.changes,
    }).toEqual({
      base: [[{ request: { kind: "commit", revision: "origin/main" } }]],
      reads: [[{ base }]],
      renamed: [[{ renamedSinceBase: BASE_READS.renamed }]],
      changes: BASE_READS.changes,
    });
  });

  it("records with no base option under no-new-findings, needing no landing commit", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const movedBasket = createRepoPath(MOVED_BASKET);
    assert(movedBasket.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      paths: {
        basket: basket.value,
        movedBasket: movedBasket.value,
        debtFile: debtFile.value,
        projectionFile: projectionFile.value,
        recordsFolder: recordsFolder.value,
      },
    });
    const settings: NamedSettingsReading = {
      ...createRenameSettings(firstEdition.value),
      runSettings: { reportOutput: "actionable", assessment: { forfeiture: "no-new-findings" } },
    };

    const recorded = await runVersionTwoRecordDebt({
      ...input,
      stages: {
        ...input.stages,
        settings: vi
          .fn<VersionTwoStages["settings"]>()
          .mockReturnValue({ outcome: "ok", value: settings }),
      },
      requested: { kind: "configured", fallback: { kind: "none" } },
      leave: [],
      projectCommand: PROJECT_COMMAND,
    });

    const askedBase = vi.mocked(input.stages.base).mock.calls;
    const engineRuns = vi.mocked(input.stages.engines).mock.calls.length;

    expect({ outcome: recorded.outcome, base: askedBase, engines: engineRuns }).toEqual({
      outcome: "ok",
      base: [[{ request: { kind: "none" } }]],
      engines: 1,
    });
  });

  it("records with no base option and no target key, leaving forfeiture to the check", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");
    const movedBasket = createRepoPath(MOVED_BASKET);
    assert(movedBasket.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      paths: {
        basket: basket.value,
        movedBasket: movedBasket.value,
        debtFile: debtFile.value,
        projectionFile: projectionFile.value,
        recordsFolder: recordsFolder.value,
      },
    });

    const recorded = await runVersionTwoRecordDebt({
      ...input,
      requested: { kind: "configured", fallback: { kind: "none" } },
      leave: [],
      projectCommand: PROJECT_COMMAND,
    });

    const askedBase = vi.mocked(input.stages.base).mock.calls;
    const engineRuns = vi.mocked(input.stages.engines).mock.calls.length;

    expect({ outcome: recorded.outcome, base: askedBase, engines: engineRuns }).toEqual({
      outcome: "ok",
      base: [[{ request: { kind: "none" } }]],
      engines: 1,
    });
  });
});

describe("runVersionTwoPruneDebt, against a given base", () => {
  it("resolves the base it is given and measures the touched set from it", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const measuredCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(measuredCommit.outcome === "ok");
    assert(areRepoPaths(RENAME_PATHS));
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      paths: RENAME_PATHS,
    });
    const landing: ResolvedBase = {
      measured: "yes",
      commit: measuredCommit.value,
      provenance: "in-history",
    };
    const stages: VersionTwoStages = {
      ...input.stages,
      reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue(BASE_READS),
      records: () => ({ outcome: "ok", value: NO_RECORDS_READING }),
      base: vi.fn<VersionTwoStages["base"]>().mockReturnValue({ outcome: "ok", value: landing }),
    };

    await runVersionTwoPruneDebt({
      ...input,
      stages,
      requested: { kind: "given", base: { kind: "commit", revision: "origin/main" } },
      forfeiture: undefined,
      projectCommand: PROJECT_COMMAND,
      settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
      settingsListEditor: { remove: vi.fn<SettingsListEditor["remove"]>() },
    });
    const measuredCall = vi.mocked(stages.touched).mock.calls[0];
    assert.isDefined(measuredCall);
    const [measured] = measuredCall;
    const baseCalls = vi.mocked(stages.base).mock.calls;
    const readsCalls = vi.mocked(stages.reads).mock.calls;

    expect({
      base: baseCalls,
      reads: readsCalls,
      changes: measured.changes,
    }).toEqual({
      base: [[{ request: { kind: "commit", revision: "origin/main" } }]],
      reads: [[{ base: landing }]],
      changes: BASE_READS.changes,
    });
  });
});

describe("runVersionTwoRecordDebt, an out-of-date projection", () => {
  it("refuses with projection-stale naming the project command and opens no records store", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const input = createOutOfDateProjectionInput({
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
      projectionFile: projectionFile.value,
    });

    const recorded = await runVersionTwoRecordDebt({
      ...input,
      leave: [],
      projectCommand: PROJECT_COMMAND,
    });

    expect(recorded).toEqual({
      outcome: "failed",
      error: {
        context: "projection",
        failure: {
          kind: "projection-stale",
          problem: {
            scope: "projection",
            engine: { name: "eslint" },
            state: "out-of-date",
            file: PROJECTION_FILE,
          },
          projectCommand: PROJECT_COMMAND,
        },
      },
    });
    expect(input.recordsStoreOf).not.toHaveBeenCalled();
  });
});

describe("runVersionTwoPruneDebt", () => {
  it("gives the run's load failure and opens no records store", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const input = createCatalogueFailingInput({
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
    });

    const pruned = await runVersionTwoPruneDebt({
      ...input,
      forfeiture: undefined,
      projectCommand: PROJECT_COMMAND,
      settingsText: {
        read: vi.fn<SettingsText["read"]>(),
        write: vi.fn<SettingsText["write"]>(),
      },
      settingsListEditor: { remove: vi.fn<SettingsListEditor["remove"]>() },
    });

    expect(pruned).toEqual({
      outcome: "failed",
      error: SETTINGS_ABSENT,
    });
    expect(input.recordsStoreOf).not.toHaveBeenCalled();
  });
});

describe("runVersionTwoPruneDebt, an out-of-date projection", () => {
  it("refuses with projection-stale naming the project command and writes no records", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const input = createOutOfDateProjectionInput({
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
      projectionFile: projectionFile.value,
    });

    const pruned = await runVersionTwoPruneDebt({
      ...input,
      forfeiture: undefined,
      projectCommand: PROJECT_COMMAND,
      settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
      settingsListEditor: { remove: vi.fn<SettingsListEditor["remove"]>() },
    });

    const storesOpened = vi.mocked(input.recordsStoreOf).mock.calls;
    const sourcesOpened = vi.mocked(input.recordsSourceFor).mock.calls;

    expect({ pruned, storesOpened, sourcesOpened }).toEqual({
      pruned: {
        outcome: "failed",
        error: {
          context: "projection",
          failure: {
            kind: "projection-stale",
            problem: {
              scope: "projection",
              engine: { name: "eslint" },
              state: "out-of-date",
              file: PROJECTION_FILE,
            },
            projectCommand: PROJECT_COMMAND,
          },
        },
      },
      storesOpened: [],
      sourcesOpened: [],
    });
  });
});

describe("runVersionTwoRecordDebt, a selected check whose reused rules can't be read", () => {
  it("gives the engine's failure and records nothing", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const input = createPluginMissingInput({
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
      projectionFile: projectionFile.value,
    });

    const recorded = await runVersionTwoRecordDebt({
      ...input,
      leave: [],
      projectCommand: PROJECT_COMMAND,
    });

    const storesOpened = vi.mocked(input.recordsStoreOf).mock.calls;
    const sourcesOpened = vi.mocked(input.recordsSourceFor).mock.calls;

    expect({ recorded, storesOpened, sourcesOpened }).toEqual({
      recorded: { outcome: "failed", error: PLUGIN_NOT_INSTALLED },
      storesOpened: [],
      sourcesOpened: [],
    });
  });
});

describe("runVersionTwoPruneDebt, a selected check whose reused rules can't be read", () => {
  it("gives the engine's failure and prunes nothing", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const input = createPluginMissingInput({
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
      projectionFile: projectionFile.value,
    });

    const pruned = await runVersionTwoPruneDebt({
      ...input,
      forfeiture: undefined,
      projectCommand: PROJECT_COMMAND,
      settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
      settingsListEditor: { remove: vi.fn<SettingsListEditor["remove"]>() },
    });

    const storesOpened = vi.mocked(input.recordsStoreOf).mock.calls;
    const sourcesOpened = vi.mocked(input.recordsSourceFor).mock.calls;

    expect({ pruned, storesOpened, sourcesOpened }).toEqual({
      pruned: { outcome: "failed", error: PLUGIN_NOT_INSTALLED },
      storesOpened: [],
      sourcesOpened: [],
    });
  });
});

const createCheckedTreeInput = (request: {
  readonly input: VersionTwoRecordInput;
  readonly projectionFile: RepoPath;
  readonly checked: {
    readonly unmatchedExcludes: readonly RepoPath[];
    readonly unmatchedFixtures: readonly UnmatchedFixture[];
    readonly fixtureFiles: readonly RepoPath[];
    readonly vendoredFiles: readonly RepoPath[];
  };
}): VersionTwoRecordInput => ({
  ...request.input,
  stages: {
    ...request.input.stages,
    tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
      outcome: "ok",
      value: {
        tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
        nestedRepositories: [],
        ...request.checked,
      },
    }),
    engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
      outcome: "ok",
      value: [{ ...createOutOfDateRun(request.projectionFile), projection: "current" }],
    }),
  },
});

describe("runVersionTwoPruneDebt, an exclude entry matching no tracked file", () => {
  it("removes the entry from the settings file and gives it back beside the pruned debt", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");
    const input = createCheckedTreeInput({
      input: createOutOfDateProjectionInput({
        repoRoot: repoRoot.value,
        recordsFolder: recordsFolder.value,
        projectionFile: projectionFile.value,
      }),
      projectionFile: projectionFile.value,
      checked: {
        unmatchedExcludes: [dist.value],
        unmatchedFixtures: [],
        fixtureFiles: [],
        vendoredFiles: [],
      },
    });
    const settingsText: SettingsText = {
      read: vi
        .fn<SettingsText["read"]>()
        .mockReturnValue({ outcome: "ok", value: '{ "exclude": ["dist"] }' }),
      write: vi.fn<SettingsText["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
    };

    const pruned = await runVersionTwoPruneDebt({
      ...input,
      forfeiture: undefined,
      projectCommand: PROJECT_COMMAND,
      settingsText,
      settingsListEditor: {
        remove: vi.fn<SettingsListEditor["remove"]>().mockReturnValue('{ "exclude": [] }'),
      },
    });

    const settingsWrites = vi.mocked(settingsText.write).mock.calls;

    expect(pruned).toEqual({
      outcome: "ok",
      value: {
        debts: { removed: [], recounted: [] },
        records: [],
        excludes: ["dist"],
        fixtures: [],
        base: { measured: "no", base: { state: "not-given" } },
        settingsFile: { written: "written" },
      },
    });
    expect(settingsWrites).toEqual([[{ text: '{ "exclude": [] }' }]]);
  });

  it("prunes nothing when the settings file cannot be read", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const paths = { projectionFile: PROJECTION_FILE, dist: "dist" };
    assert(areRepoPaths(paths));
    const { projectionFile, dist } = paths;
    const input = createCheckedTreeInput({
      input: createOutOfDateProjectionInput({
        repoRoot: repoRoot.value,
        recordsFolder: recordsFolder.value,
        projectionFile,
      }),
      projectionFile,
      checked: {
        unmatchedExcludes: [dist],
        unmatchedFixtures: [],
        fixtureFiles: [],
        vendoredFiles: [],
      },
    });
    const settingsText: SettingsText = {
      read: vi.fn<SettingsText["read"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "file-unreadable", path: "/repo/hone.config.json", detail: "EACCES" },
      }),
      write: vi.fn<SettingsText["write"]>(),
    };

    const pruned = await runVersionTwoPruneDebt({
      ...input,
      forfeiture: undefined,
      projectCommand: PROJECT_COMMAND,
      settingsText,
      settingsListEditor: { remove: vi.fn<SettingsListEditor["remove"]>() },
    });

    expect(pruned).toEqual({
      outcome: "failed",
      error: {
        context: "files",
        failure: { kind: "file-unreadable", path: "/repo/hone.config.json", detail: "EACCES" },
      },
    });
    expect(input.recordsStoreOf).not.toHaveBeenCalled();
    expect(settingsText.write).not.toHaveBeenCalled();
  });

  it("gives back the debt it already pruned beside the failure when the settings file cannot be written", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const files = { ...RENAME_PATHS, dist: "dist" };
    assert(areRepoPaths(files));
    const { dist, ...paths } = files;
    const { projectionFile, debtFile, movedBasket } = paths;
    const edition = firstEdition.value;
    const input = createCheckedTreeInput({
      input: createRenameAnsweringInput({ edition, repoRoot: repoRoot.value, paths }),
      projectionFile,
      checked: {
        unmatchedExcludes: [dist],
        unmatchedFixtures: [],
        fixtureFiles: [],
        vendoredFiles: [],
      },
    });
    const counted = createCountedDebt({ debtFile, site: movedBasket, findings: 3 });
    const failure = {
      kind: "file-unwritable",
      path: "/repo/hone.config.json",
      detail: "EACCES",
    } as const;

    const pruned = await runVersionTwoPruneDebt({
      ...input,
      stages: {
        ...input.stages,
        records: () => ({ outcome: "ok", value: { ...NO_RECORDS_READING, records: [counted] } }),
        renamed: () => ({ measured: "yes", renamed: new Map() }),
      },
      forfeiture: undefined,
      projectCommand: PROJECT_COMMAND,
      settingsText: {
        read: () => ({ outcome: "ok", value: '{ "exclude": ["dist"] }' }),
        write: () => ({ outcome: "failed", error: failure }),
      },
      settingsListEditor: { remove: () => '{ "exclude": [] }' },
    });

    expect(pruned).toEqual({
      outcome: "ok",
      value: {
        base: { measured: "no", base: { state: "not-given" } },
        debts: {
          removed: [{ place: counted.place, debt: counted.record, reason: "file-gone" }],
          recounted: [],
        },
        records: [],
        excludes: [],
        fixtures: [],
        settingsFile: { written: "failed", failure },
      },
    });
  });
});

describe("runVersionTwoPruneDebt, no-new-findings without a landing commit", () => {
  it("refuses with landing-revision-required and runs no engine", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const input = createOutOfDateProjectionInput({
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
      projectionFile: projectionFile.value,
    });

    const pruned = await runVersionTwoPruneDebt({
      ...input,
      forfeiture: "no-new-findings",
      projectCommand: PROJECT_COMMAND,
      settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
      settingsListEditor: { remove: vi.fn<SettingsListEditor["remove"]>() },
    });

    expect(pruned).toEqual({
      outcome: "failed",
      error: { context: "settings", failure: { kind: "landing-revision-required" } },
    });
    expect(input.stages.engines).not.toHaveBeenCalled();
  });
});

describe("runVersionTwoRecordDebt, no-new-findings in the config file", () => {
  it("refuses a base revision that is not a full commit SHA and runs no engine", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const input = createOutOfDateProjectionInput({
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
      projectionFile: projectionFile.value,
    });
    const settings = vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
      outcome: "ok",
      value: {
        ...PROJECTION_SETTINGS,
        runSettings: { reportOutput: "actionable", assessment: { forfeiture: "no-new-findings" } },
      },
    });

    const recorded = await runVersionTwoRecordDebt({
      ...input,
      stages: { ...input.stages, settings },
      requested: { kind: "given", base: { kind: "commit", revision: "origin/main" } },
      leave: [],
      projectCommand: PROJECT_COMMAND,
    });

    expect(recorded).toEqual({
      outcome: "failed",
      error: { context: "settings", failure: { kind: "landing-revision-required" } },
    });
    expect(input.stages.engines).not.toHaveBeenCalled();
  });
});

describe("runVersionTwoAuthorise", () => {
  it("gives the catalogue's load failure and reads no records", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const input = createCatalogueFailingInput({
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
    });

    const authorised = runVersionTwoAuthorise({
      ...input,
      intent: "add",
      authorising: { ...AUTHORISING, file: source.value },
    });

    expect(authorised).toEqual({ outcome: "failed", error: SETTINGS_ABSENT });
    expect(input.recordsSourceFor).not.toHaveBeenCalled();
  });

  it("reads the records against the run's content with the team's symptoms, without reading the run's records", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const teamSymptom: Symptom = { ...CLAIMED_TYPE, ruleSet: acme, name: "team-cast" };
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const notRecordsFile = createRepoPath("hone-records/x");
    assert(notRecordsFile.outcome === "ok");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const base = createOutOfDateProjectionInput({
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
      projectionFile: projectionFile.value,
    });
    const settings = base.stages.settings({
      ruleContent: {
        tool: createToolRuleSetInEffect({ tool: CATALOGUE }),
        createRuleContent: vi.fn<ToolRuleContent["createRuleContent"]>(),
      },
    });
    assert(settings.outcome === "ok");
    const team = { ruleSet: acme, catalogue: { ...CATALOGUE, symptoms: [teamSymptom] } };
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: CATALOGUE }, team],
    });
    const recordsSourceFor = vi.fn<RecordsSourceFor>().mockReturnValue({
      read: vi.fn().mockReturnValue({
        outcome: "failed",
        error: { kind: "not-a-records-file", file: notRecordsFile.value },
      }),
    });

    runVersionTwoAuthorise({
      ...base,
      stages: {
        ...base.stages,
        settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
          outcome: "ok",
          value: {
            ...settings.value,
            content,
          },
        }),
      },
      recordsSourceFor,
      intent: "add",
      authorising: {
        ...AUTHORISING,
        file: source.value,
        answers: { ruleSet: acme, name: "team-cast" },
      },
    });

    expect(recordsSourceFor).toHaveBeenCalledExactlyOnceWith({ content });
    expect(base.stages.records).not.toHaveBeenCalled();
  });
});

const SPLIT_LANDINGS: readonly { readonly landing: number }[] = [{ landing: 1 }, { landing: 0 }];

describe("runVersionTwoRecordDebt, a split under no-new-findings", () => {
  it.each(SPLIT_LANDINGS)(
    "records the new file's site whatever the landing total of $landing across the changed files",
    async ({ landing }) => {
      const repoRoot = createAbsoluteRoot(REPO_ROOT);
      assert(repoRoot.outcome === "ok");
      const landingRevisionCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
      assert(landingRevisionCommit.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      assert(areRepoPaths(RENAME_PATHS));
      const input = createRenameAnsweringInput({
        edition: firstEdition.value,
        repoRoot: repoRoot.value,
        paths: RENAME_PATHS,
      });
      const counted = createCountedDebt({
        debtFile: RENAME_PATHS.debtFile,
        site: RENAME_PATHS.basket,
        findings: landing,
      });
      const records: RecordsReading = {
        ...createRenameRecords({ basket: RENAME_PATHS.basket, debtFile: RENAME_PATHS.debtFile }),
        records: [counted],
        base: { measured: "yes", placements: [counted] },
      };
      const settings: NamedSettingsReading = {
        ...createRenameSettings(firstEdition.value),
        runSettings: { reportOutput: "actionable", assessment: { forfeiture: "no-new-findings" } },
      };

      const recorded = await runVersionTwoRecordDebt({
        ...input,
        stages: {
          ...input.stages,
          settings: () => ({ outcome: "ok", value: settings }),
          records: () => ({ outcome: "ok", value: records }),
          renamed: () => ({ measured: "yes", renamed: new Map() }),
          touched: () => ({
            measured: "pinned-ancestor",
            paths: new Set([RENAME_PATHS.basket, RENAME_PATHS.movedBasket]),
            landingRevision: landingRevisionCommit.value,
          }),
        },
        requested: { kind: "given", base: { kind: "target", target: "origin/main" } },
        leave: [],
        projectCommand: PROJECT_COMMAND,
      });

      assert(recorded.outcome === "ok", "record-debt completes");

      expect(recorded.value.outcomes).toEqual([
        {
          ruleSet: TOOL_RULE_SET,
          address: CAST_ADDRESS,
          file: MOVED_BASKET,
          effect: "recorded",
          findings: 1,
        },
      ]);
    },
  );
});

describe("runVersionTwoRecordDebt, a pair the landing held file-wide under no-new-findings", () => {
  it("writes the count the run answers", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const landingRevisionCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(landingRevisionCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(areRepoPaths(RENAME_PATHS));
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      paths: RENAME_PATHS,
    });
    const counted = createCountedDebt({
      debtFile: RENAME_PATHS.debtFile,
      site: RENAME_PATHS.movedBasket,
      findings: 0,
    });
    const records: RecordsReading = {
      ...createRenameRecords({ basket: RENAME_PATHS.basket, debtFile: RENAME_PATHS.debtFile }),
      records: [counted],
    };

    const recorded = await runVersionTwoRecordDebt({
      ...input,
      stages: {
        ...input.stages,
        settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
          outcome: "ok",
          value: {
            ...createRenameSettings(firstEdition.value),
            runSettings: {
              reportOutput: "actionable",
              assessment: { forfeiture: "no-new-findings" },
            },
          },
        }),
        reads: () => createFileWideLandingReads(RENAME_PATHS.movedBasket),
        records: vi
          .fn<VersionTwoStages["records"]>()
          .mockReturnValue({ outcome: "ok", value: records }),
        touched: vi.fn<VersionTwoStages["touched"]>().mockReturnValue({
          measured: "pinned-ancestor",
          paths: new Set([RENAME_PATHS.movedBasket]),
          landingRevision: landingRevisionCommit.value,
        }),
      },
      requested: { kind: "given", base: { kind: "target", target: "origin/main" } },
      leave: [],
      projectCommand: PROJECT_COMMAND,
    });
    assert(recorded.outcome === "ok", "record-debt completes");

    expect(recorded.value.recounted).toEqual([
      { place: counted.place, debt: counted.record, findings: 1 },
    ]);
  });
});

describe("runVersionTwoRecordDebt, a debt a check would forfeit", () => {
  it("leaves forfeiture to the check under this-run, so it writes the count the run answers on a touched file too", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(areRepoPaths(RENAME_PATHS));
    const { basket, movedBasket, debtFile } = RENAME_PATHS;
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      paths: RENAME_PATHS,
    });
    const counted = createCountedDebt({ debtFile, site: movedBasket, findings: 0 });
    const touched = vi.fn<VersionTwoStages["touched"]>().mockReturnValue({ measured: "elsewhere" });

    const recorded = await runVersionTwoRecordDebt({
      ...input,
      stages: {
        ...input.stages,
        records: () => ({
          outcome: "ok",
          value: { ...createRenameRecords({ basket, debtFile }), records: [counted] },
        }),
        touched,
      },
      requested: { kind: "given", base: { kind: "target", target: "origin/main" } },
      leave: [],
      projectCommand: PROJECT_COMMAND,
    });
    assert(recorded.outcome === "ok", "record-debt completes");

    const [call] = touched.mock.calls;
    assert.isDefined(call);
    const [asked] = call;

    expect({ scope: asked.scope, recounted: recorded.value.recounted }).toEqual({
      scope: { forfeiture: "elsewhere" },
      recounted: [{ place: counted.place, debt: counted.record, findings: 1 }],
    });
  });
});

describe("runVersionTwoPruneDebt, a pair the landing held file-wide under no-new-findings", () => {
  it("writes the count the run answers", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const landingRevisionCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(landingRevisionCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(areRepoPaths(RENAME_PATHS));
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      paths: RENAME_PATHS,
    });
    const counted = createCountedDebt({
      debtFile: RENAME_PATHS.debtFile,
      site: RENAME_PATHS.movedBasket,
      findings: 0,
    });
    const records: RecordsReading = {
      ...createRenameRecords({ basket: RENAME_PATHS.basket, debtFile: RENAME_PATHS.debtFile }),
      records: [counted],
    };

    const pruned = await runVersionTwoPruneDebt({
      ...input,
      stages: {
        ...input.stages,
        reads: () => createFileWideLandingReads(RENAME_PATHS.movedBasket),
        records: vi
          .fn<VersionTwoStages["records"]>()
          .mockReturnValue({ outcome: "ok", value: records }),
        touched: vi.fn<VersionTwoStages["touched"]>().mockReturnValue({
          measured: "pinned-ancestor",
          paths: new Set([RENAME_PATHS.movedBasket]),
          landingRevision: landingRevisionCommit.value,
        }),
      },
      requested: { kind: "given", base: { kind: "target", target: "origin/main" } },
      forfeiture: "no-new-findings",
      projectCommand: PROJECT_COMMAND,
      settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
      settingsListEditor: { remove: vi.fn<SettingsListEditor["remove"]>() },
    });
    assert(pruned.outcome === "ok", "prune-debt completes");

    expect(pruned.value.debts.recounted).toEqual([
      { place: counted.place, debt: counted.record, findings: 1 },
    ]);
  });
});

const createFolderRun = (request: Parameters<typeof createRenameRun>[0]) => {
  const input = createRenameAnsweringInput(request);
  const held = createHeld({
    debtFile: request.paths.debtFile,
    mapEditToWritten: request.mapEditToWritten,
  });
  return { input, held };
};

const createAuthorisingInFolder = (
  request: Parameters<typeof createRenameRun>[0] & { readonly source: RepoPath },
): Parameters<typeof runVersionTwoAuthorise>[0] => {
  const { input, held } = createFolderRun(request);
  const records = createRenameRecords(request.paths);
  const reading: HeldRecords = {
    ...held,
    mapDocumentsToReading: () => ({ outcome: "ok", value: records }),
  };
  return {
    ...input,
    recordsSourceFor: () => ({ read: () => ({ outcome: "ok", value: reading }) }),
    intent: "add",
    authorising: {
      ...AUTHORISING,
      file: request.source,
      answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
    },
  };
};

describe("the records folder the input hands in", () => {
  it("records the run's new debt in that folder", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = { ...RENAME_PATHS, recordsFolder: "config/records" };
    assert(areRepoPaths(paths));
    const mapEditToWritten = vi
      .fn<HeldRecords["mapEditToWritten"]>()
      .mockReturnValue({ outcome: "ok", value: WRITTEN_EDIT });
    const { input, held } = createFolderRun({
      repoRoot: repoRoot.value,
      edition: firstEdition.value,
      paths,
      mapEditToWritten,
    });
    const counted = createCountedDebt({
      debtFile: paths.debtFile,
      site: paths.basket,
      findings: 1,
    });

    await runVersionTwoRecordDebt({
      ...input,
      stages: {
        ...input.stages,
        records: () => ({ outcome: "ok", value: createCountedReading(counted) }),
        renamed: () => ({ measured: "yes", renamed: new Map() }),
        touched: () => ({ measured: "yes", paths: new Set([paths.basket, paths.movedBasket]) }),
      },
      recordsSourceFor: () => ({ read: () => ({ outcome: "ok", value: held }) }),
      requested: { kind: "given", base: { kind: "target", target: "origin/main" } },
      leave: [],
      projectCommand: PROJECT_COMMAND,
    });
    const edited = mapEditToWritten.mock.calls;

    expect(edited).toEqual([
      [
        {
          edit: {
            write: [
              {
                file: "config/records/debt/claimed-type.json",
                entries: [
                  {
                    kind: "added",
                    record: {
                      kind: "debt",
                      answers: "claimed-type#cast-expressions",
                      file: paths.movedBasket,
                      findings: 1,
                    },
                  },
                ],
              },
            ],
            remove: [],
            removed: [],
          },
        },
      ],
    ]);
  });

  it("authorises a location in that folder", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = { ...RENAME_PATHS, recordsFolder: "config/records" };
    assert(areRepoPaths(paths));
    const mapEditToWritten = vi
      .fn<HeldRecords["mapEditToWritten"]>()
      .mockReturnValue({ outcome: "ok", value: WRITTEN_EDIT });
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const request = createAuthorisingInFolder({
      repoRoot: repoRoot.value,
      edition: firstEdition.value,
      paths,
      source: source.value,
      mapEditToWritten,
    });

    runVersionTwoAuthorise(request);
    const [call] = mapEditToWritten.mock.calls;
    assert.isDefined(call);
    const [{ edit }] = call;

    expect(edit).toEqual({
      write: [
        {
          file: "config/records/authorised-locations/claimed-type.json",
          entries: [expect.anything()],
        },
      ],
      remove: [],
      removed: [],
    });
  });

  it("adds the location with everything that was authorised", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = { ...RENAME_PATHS, recordsFolder: "config/records" };
    assert(areRepoPaths(paths));
    const mapEditToWritten = vi
      .fn<HeldRecords["mapEditToWritten"]>()
      .mockReturnValue({ outcome: "ok", value: WRITTEN_EDIT });
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const request = createAuthorisingInFolder({
      repoRoot: repoRoot.value,
      edition: firstEdition.value,
      paths,
      source: source.value,
      mapEditToWritten,
    });

    runVersionTwoAuthorise(request);
    const [call] = mapEditToWritten.mock.calls;
    assert.isDefined(call);
    const [{ edit }] = call;
    const [document] = edit.write;
    assert.isDefined(document);

    expect(document.entries).toEqual([
      {
        kind: "added",
        record: {
          kind: "authorised-location",
          answers: "claimed-type",
          case: "a cast at a boundary",
          file: "src/a.ts",
          owes: "the boundary type",
          whyChain: {
            owner: "platform",
            readback: "the cast stays",
            rootCause: "the boundary is untyped",
            rootEvidence: "src/a.ts",
            whys: [],
          },
        },
      },
    ]);
  });
});

describe("runVersionTwoPruneDebt, a fixtures entry matching no folder the run checks", () => {
  it("removes each fixtures name the checked tree judged unmatched and gives it back", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const webFolder = createRepoPath("web");
    assert(webFolder.outcome === "ok");
    const input = createCheckedTreeInput({
      input: createOutOfDateProjectionInput({
        repoRoot: repoRoot.value,
        recordsFolder: recordsFolder.value,
        projectionFile: projectionFile.value,
      }),
      projectionFile: projectionFile.value,
      checked: {
        unmatchedExcludes: [],
        unmatchedFixtures: [{ folders: [webFolder.value], name: "test-data" }],
        fixtureFiles: [],
        vendoredFiles: [],
      },
    });
    const settingsText: SettingsText = {
      read: vi.fn<SettingsText["read"]>().mockReturnValue({ outcome: "ok", value: "{}" }),
      write: vi.fn<SettingsText["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
    };
    const settingsListEditor: SettingsListEditor = {
      remove: vi.fn<SettingsListEditor["remove"]>().mockReturnValue('{ "fixtures": [] }'),
    };

    const pruned = await runVersionTwoPruneDebt({
      ...input,
      forfeiture: undefined,
      projectCommand: PROJECT_COMMAND,
      settingsText,
      settingsListEditor,
    });

    const removeCalls = vi.mocked(settingsListEditor.remove).mock.calls;

    expect(pruned).toEqual({
      outcome: "ok",
      value: {
        debts: { removed: [], recounted: [] },
        records: [],
        excludes: [],
        fixtures: [{ folders: ["web"], name: "test-data" }],
        base: { measured: "no", base: { state: "not-given" } },
        settingsFile: { written: "written" },
      },
    });
    expect(removeCalls).toEqual([
      [
        {
          text: "{}",
          removals: { exclude: [], fixtures: [{ folders: ["web"], name: "test-data" }] },
        },
      ],
    ]);
  });
});
