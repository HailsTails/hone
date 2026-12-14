import { assert, describe, expect, it, vi } from "vitest";

import type { AuthoriseRequest } from "../application/ports/authorising.ts";
import type { BaseReads } from "../application/ports/base-reads.ts";
import type { NamedEngineRun } from "../application/ports/engine/engine-run.ts";
import type { RecordsEditor } from "../application/ports/records/records-editor.ts";
import type { RecordsStoreOf } from "../application/ports/records/records-store.ts";
import type { ExcludeEntriesEditor } from "../application/ports/settings/exclude-entries-editor.ts";
import type { SettingsText } from "../application/ports/settings/settings-text.ts";
import type { NamedSettingsReading } from "../application/run/settings/read-settings.ts";
import type { VersionTwoStages } from "../application/run/version-two-run.ts";
import type {
  Check,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../domain/language-layer/symptom-catalogue.ts";
import type { PlacedRecord, RecordsReading } from "../domain/records/hone-records/hone-record.ts";
import type { RunLoadFailure } from "../domain/report/run-load-failure.ts";
import type { AbsolutePath } from "../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../domain/repository/absolute-path.ts";
import { createCommit } from "../domain/repository/commit.ts";
import { repoPathOf } from "../domain/repository/repo-path-of.ts";
import type { RepoPath } from "../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../domain/repository/repo-path.ts";
import type { ResolvedBase } from "../domain/repository/resolved-base.ts";
import { TOOL_RULE_SET } from "../domain/rule-set/clause-address.ts";
import { createEdition } from "../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../domain/rule-set/create-rule-set-name.ts";
import type { Edition } from "../domain/rule-set/edition-types.ts";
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

const AUTHORISING: AuthoriseRequest = {
  answers: { ruleSet: "hone", name: "CD#CD-1#any-cast" },
  file: repoPathOf("src/a.ts"),
  case: "a cast at a boundary",
  owes: "the boundary type",
  whys: [],
  rootCause: "the boundary is untyped",
  rootEvidence: "src/a.ts",
  readback: "the cast stays",
  owner: "platform",
};

const PROJECT_COMMAND = "node /tool/hone.js project --repo /repo";

const SETTINGS_ABSENT: RunLoadFailure = {
  context: "shared",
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
      landing: vi.fn<BaseReads["landing"]>().mockResolvedValue([]),
    }),
    records: vi.fn<VersionTwoStages["records"]>(),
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
  recordsReader: { recordsReadingOf: vi.fn() },
  recordsEditor: {
    documentsWithAdded: vi.fn(),
    documentsWithRepointed: vi.fn(),
    placeOfAddition: vi.fn(),
    mapRecountsToDocuments: vi.fn(),
    documentsWithRemoved: vi.fn(),
    replaceRecord: vi.fn(),
  },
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
  clauses: [],
  namedBans: [],
  checks: [],
};

const OUT_OF_DATE_ESLINT_RUN: NamedEngineRun = {
  mechanism: "eslint",
  hits: [],
  nativeExceptions: [],
  coverableKinds: [],
  projection: "out-of-date",
  projectionFile: repoPathOf("hone.eslint.ts"),
  coverage: { kind: "scoped", candidateFiles: [], inapplicable: [] },
  comparedOutputs: [],
  slices: [],
  measured: [],
  nestedConfigurations: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
};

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
  notes: [],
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
}): VersionTwoRecordInput => ({
  ...createCatalogueFailingInput(request),
  stages: {
    catalogue: vi.fn<VersionTwoStages["catalogue"]>().mockReturnValue({
      outcome: "ok",
      value: CATALOGUE,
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
      landing: vi.fn<BaseReads["landing"]>().mockResolvedValue([]),
    }),
    records: vi
      .fn<VersionTwoStages["records"]>()
      .mockReturnValue({ outcome: "ok", value: NO_RECORDS_READING }),
    tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
      outcome: "ok",
      value: {
        tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
        nestedRepositories: [],
        unmatchedExcludes: [],
      },
    }),
    engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
      outcome: "ok",
      value: [OUT_OF_DATE_ESLINT_RUN],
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

const BASKET = repoPathOf("src/basket.ts");

const MOVED_BASKET = repoPathOf("src/basket/basket.ts");

const DEBT_FILE = repoPathOf("hone-records/debt/claimed-type.json");

const DEBT_ON_BASKET = {
  place: { file: DEBT_FILE, index: 0 },
  record: {
    kind: "debt",
    symptom: CLAIMED_TYPE,
    reach: { reaches: "one-check", check: CAST_CHECK },
    file: BASKET,
    holding: { held: "stated" },
  },
} satisfies PlacedRecord;

const COUNTED_DEBT: PlacedRecord = {
  place: DEBT_ON_BASKET.place,
  record: {
    kind: "debt",
    symptom: CLAIMED_TYPE,
    reach: { reaches: "one-check", check: CAST_CHECK },
    file: MOVED_BASKET,
    holding: { held: "stated" },
    findings: 3,
  },
};

const COUNTED_DEBT_LOWERED = { place: COUNTED_DEBT.place, debt: COUNTED_DEBT.record, findings: 1 };

const COUNTED_DEBT_READING: RecordsReading = {
  records: [COUNTED_DEBT],
  refused: [],
  notes: [],
  base: { measured: "yes", placements: [COUNTED_DEBT] },
};

const CAST_ADDRESS = "claimed-type#cast-expressions";

const MOVED_CAST: BoundCheckMeasurement = {
  check: CAST_ADDRESS,
  file: MOVED_BASKET,
  ruleSet: TOOL_RULE_SET,
};

const FILE_WIDE_LANDING_READS: BaseReads = {
  records: vi.fn<BaseReads["records"]>(),
  renamed: vi.fn<BaseReads["renamed"]>(),
  changes: vi.fn<BaseReads["changes"]>(),
  comparability: vi.fn<BaseReads["comparability"]>(),
  changedFiles: vi.fn<BaseReads["changedFiles"]>(),
  landing: () => Promise.resolve([{ ...MOVED_CAST, ruleSet: "hone", landing: "file-wide" }]),
};

const CAST_IN_MOVED_BASKET_RUN: NamedEngineRun = {
  mechanism: "walker",
  hits: [
    {
      ...MOVED_CAST,
      ruleSet: TOOL_RULE_SET,
      anchor: { line: 3, column: 0 },
      snippet: "as Basket",
    },
  ],
  nativeExceptions: [],
  coverableKinds: [],
  projection: "none",
  coverage: { kind: "scoped", candidateFiles: [MOVED_BASKET], inapplicable: [] },
  comparedOutputs: [],
  slices: [],
  measured: [MOVED_CAST],
  nestedConfigurations: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
};

const HELD_DOCUMENTS = [{ file: DEBT_FILE, document: { version: 2, records: [] } }];

const CAST_WALKER_BINDING = {
  address: CAST_ADDRESS,
  ruleSet: TOOL_RULE_SET,
  engine: "walker",
  pieceRoot: "/install/cast",
  settings: {},
  checkSettings: {},
  anchor: { kind: "file" },
} satisfies Omit<CheckBinding, "edition">;

const createRenameSettings = (edition: Edition): NamedSettingsReading => ({
  ...PROJECTION_SETTINGS,
  selection: {
    ...PROJECTION_SETTINGS.selection,
    selected: [
      {
        address: { ruleSet: TOOL_RULE_SET, check: CAST_ADDRESS },
        check: CAST_CHECK,
        exceptions: "allowed",
        binding: { ...CAST_WALKER_BINDING, edition },
        editions: { declared: [edition], default: edition, latest: edition },
      },
    ],
  },
});

const RENAME_RECORDS: RecordsReading = {
  records: [DEBT_ON_BASKET],
  refused: [],
  notes: [],
  base: { measured: "yes", placements: [DEBT_ON_BASKET] },
};

const createRenameAnsweringInput = (request: {
  readonly edition: Edition;
  readonly repoRoot: AbsolutePath;
  readonly recordsFolder: RepoPath;
}): VersionTwoRecordInput => {
  const input = createOutOfDateProjectionInput(request);
  return {
    ...input,
    stages: {
      ...input.stages,
      catalogue: vi.fn<VersionTwoStages["catalogue"]>().mockReturnValue({
        outcome: "ok",
        value: {
          ...CATALOGUE,
          symptoms: [CLAIMED_TYPE],
          checks: [CAST_CHECK],
        },
      }),
      settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
        outcome: "ok",
        value: createRenameSettings(request.edition),
      }),
      tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
        outcome: "ok",
        value: {
          tree: { tracked: [MOVED_BASKET], unchecked: [], declaredConfigRoots: [] },
          nestedRepositories: [],
          unmatchedExcludes: [],
        },
      }),
      records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({
        outcome: "ok",
        value: RENAME_RECORDS,
      }),
      engines: vi
        .fn<VersionTwoStages["engines"]>()
        .mockResolvedValue({ outcome: "ok", value: [CAST_IN_MOVED_BASKET_RUN] }),
      renamed: vi.fn<VersionTwoStages["renamed"]>().mockReturnValue({
        measured: "yes",
        renamed: new Map([[MOVED_BASKET, { basePath: BASKET, content: "unchanged" }]]),
      }),
    },
    recordsSourceFor: vi.fn<RecordsSourceFor>().mockReturnValue({
      read: vi.fn().mockReturnValue({ outcome: "ok", value: HELD_DOCUMENTS }),
    }),
    recordsStoreOf: vi
      .fn<RecordsStoreOf>()
      .mockReturnValue({ apply: vi.fn().mockReturnValue({ outcome: "ok", value: undefined }) }),
    recordsEditor: {
      ...input.recordsEditor,
      documentsWithRepointed: vi
        .fn<RecordsEditor["documentsWithRepointed"]>()
        .mockReturnValue({ outcome: "ok", value: HELD_DOCUMENTS }),
      documentsWithAdded: vi.fn().mockReturnValue({ outcome: "ok", value: [] }),
      mapRecountsToDocuments: vi
        .fn<RecordsEditor["mapRecountsToDocuments"]>()
        .mockReturnValue({ outcome: "ok", value: [] }),
    },
  };
};

describe("runVersionTwoRecordDebt, debt the run answers across a rename", () => {
  it("repoints the debt held at the file's path in the base to the path git sees it renamed to, recording nothing, writing the count it was missing, and reading no records past the run's", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
    });

    const recorded = await runVersionTwoRecordDebt({
      ...input,
      leave: [],
      projectCommand: PROJECT_COMMAND,
    });

    expect({
      recorded,
      repointed: vi.mocked(input.recordsEditor.documentsWithRepointed).mock.calls,
      read: vi.mocked(input.recordsReader.recordsReadingOf).mock.calls,
    }).toEqual({
      recorded: {
        outcome: "ok",
        value: {
          base: { measured: "no", base: { state: "not-given" } },
          outcomes: [],
          moved: [{ place: DEBT_ON_BASKET.place, file: MOVED_BASKET }],
          increased: [],
          unraised: [],
          recounted: [
            {
              place: DEBT_ON_BASKET.place,
              debt: {
                kind: "debt",
                symptom: CLAIMED_TYPE,
                reach: { reaches: "one-check", check: CAST_CHECK },
                file: MOVED_BASKET,
                holding: { held: "stated" },
              },
              findings: 1,
            },
          ],
        },
      },
      repointed: [
        [
          {
            documents: HELD_DOCUMENTS,
            repointings: [{ place: DEBT_ON_BASKET.place, file: MOVED_BASKET }],
          },
        ],
      ],
      read: [],
    });
  });
});

describe("runVersionTwoRecordDebt, debt the run answers fewer findings with", () => {
  it("lowers the over-counted debt with no new finding to record, recording nothing", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
    });
    const mapRecountsToDocuments = vi
      .fn<RecordsEditor["mapRecountsToDocuments"]>()
      .mockReturnValue({ outcome: "ok", value: HELD_DOCUMENTS });

    const recorded = await runVersionTwoRecordDebt({
      ...input,
      stages: {
        ...input.stages,
        records: vi
          .fn<VersionTwoStages["records"]>()
          .mockReturnValue({ outcome: "ok", value: COUNTED_DEBT_READING }),
        renamed: vi
          .fn<VersionTwoStages["renamed"]>()
          .mockReturnValue({ measured: "yes", renamed: new Map() }),
      },
      recordsEditor: { ...input.recordsEditor, mapRecountsToDocuments },
      leave: [],
      projectCommand: PROJECT_COMMAND,
    });

    expect({ recorded, recounts: mapRecountsToDocuments.mock.calls }).toEqual({
      recorded: {
        outcome: "ok",
        value: {
          base: { measured: "no", base: { state: "not-given" } },
          outcomes: [],
          moved: [],
          recounted: [COUNTED_DEBT_LOWERED],
          unraised: [],
          increased: [],
        },
      },
      recounts: [
        [{ documents: HELD_DOCUMENTS, recounts: [{ place: COUNTED_DEBT.place, findings: 1 }] }],
      ],
    });
  });
});

describe("runVersionTwoPruneDebt, debt the run answers fewer findings with", () => {
  it("recounts the debt against the run's touched set, removing nothing", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
    });
    const touched = vi
      .fn<VersionTwoStages["touched"]>()
      .mockReturnValue({ measured: "yes", paths: new Set() });
    const mapRecountsToDocuments = vi
      .fn<RecordsEditor["mapRecountsToDocuments"]>()
      .mockReturnValue({ outcome: "ok", value: HELD_DOCUMENTS });

    const pruned = await runVersionTwoPruneDebt({
      ...input,
      stages: {
        ...input.stages,
        records: vi
          .fn<VersionTwoStages["records"]>()
          .mockReturnValue({ outcome: "ok", value: COUNTED_DEBT_READING }),
        renamed: vi
          .fn<VersionTwoStages["renamed"]>()
          .mockReturnValue({ measured: "yes", renamed: new Map() }),
        touched,
      },
      recordsEditor: {
        ...input.recordsEditor,
        mapRecountsToDocuments,
        documentsWithRemoved: vi
          .fn<RecordsEditor["documentsWithRemoved"]>()
          .mockReturnValue({ outcome: "ok", value: { write: [], remove: [] } }),
      },
      forfeiture: undefined,
      projectCommand: PROJECT_COMMAND,
      settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
      excludeEntriesEditor: { remove: vi.fn<ExcludeEntriesEditor["remove"]>() },
    });

    expect(pruned).toEqual({
      outcome: "ok",
      value: {
        base: { measured: "no", base: { state: "not-given" } },
        debts: { removed: [], recounted: [COUNTED_DEBT_LOWERED], unraised: [] },
        records: [],
        excludes: [],
      },
    });
  });
});

describe("runVersionTwoRecordDebt, against a given base", () => {
  it("resolves the base it is given, follows renames from it and measures the touched set from it", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const measuredCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(measuredCommit.outcome === "ok");
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
    });
    const landing: ResolvedBase = {
      measured: "yes",
      commit: measuredCommit.value,
      provenance: "in-history",
    };
    const reads: BaseReads = {
      records: vi.fn<BaseReads["records"]>(),
      renamed: vi.fn<BaseReads["renamed"]>(),
      changes: vi.fn<BaseReads["changes"]>(),
      comparability: vi.fn<BaseReads["comparability"]>(),
      changedFiles: vi.fn<BaseReads["changedFiles"]>(),
      landing: vi.fn<BaseReads["landing"]>().mockResolvedValue([]),
    };
    const stages: VersionTwoStages = {
      ...input.stages,
      base: vi.fn<VersionTwoStages["base"]>().mockReturnValue({ outcome: "ok", value: landing }),
      reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue(reads),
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
    const [[measured]] = vi.mocked(stages.touched).mock.calls;

    expect({
      base: vi.mocked(stages.base).mock.calls,
      reads: vi.mocked(stages.reads).mock.calls,
      renamed: vi.mocked(stages.renamed).mock.calls,
      changes: measured.changes,
    }).toEqual({
      base: [[{ request: { kind: "commit", revision: "origin/main" } }]],
      reads: [[{ base: landing }]],
      renamed: [[{ renamedSinceBase: reads.renamed }]],
      changes: reads.changes,
    });
  });

  it("records with no base option under no-new-findings, needing no landing commit", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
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
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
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
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const measuredCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(measuredCommit.outcome === "ok");
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
    });
    const landing: ResolvedBase = {
      measured: "yes",
      commit: measuredCommit.value,
      provenance: "in-history",
    };
    const reads: BaseReads = {
      records: vi.fn<BaseReads["records"]>(),
      renamed: vi.fn<BaseReads["renamed"]>(),
      changes: vi.fn<BaseReads["changes"]>(),
      comparability: vi.fn<BaseReads["comparability"]>(),
      changedFiles: vi.fn<BaseReads["changedFiles"]>(),
      landing: vi.fn<BaseReads["landing"]>().mockResolvedValue([]),
    };
    const stages: VersionTwoStages = {
      ...input.stages,
      reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue(reads),
      records: () => ({ outcome: "ok", value: NO_RECORDS_READING }),
      base: vi.fn<VersionTwoStages["base"]>().mockReturnValue({ outcome: "ok", value: landing }),
      touched: vi
        .fn<VersionTwoStages["touched"]>()
        .mockReturnValue({ measured: "yes", paths: new Set() }),
    };

    await runVersionTwoPruneDebt({
      ...input,
      stages,
      requested: { kind: "given", base: { kind: "commit", revision: "origin/main" } },
      forfeiture: undefined,
      projectCommand: PROJECT_COMMAND,
      settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
      excludeEntriesEditor: { remove: vi.fn<ExcludeEntriesEditor["remove"]>() },
    });
    const [[measured]] = vi.mocked(stages.touched).mock.calls;

    expect({
      base: vi.mocked(stages.base).mock.calls,
      reads: vi.mocked(stages.reads).mock.calls,
      changes: measured.changes,
    }).toEqual({
      base: [[{ request: { kind: "commit", revision: "origin/main" } }]],
      reads: [[{ base: landing }]],
      changes: reads.changes,
    });
  });
});

describe("runVersionTwoRecordDebt, an out-of-date projection", () => {
  it("refuses with projection-stale naming the project command and opens no records store", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const input = createOutOfDateProjectionInput({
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
      error: {
        context: "shared",
        failure: {
          kind: "projection-stale",
          problem: {
            scope: "projection",
            engine: { name: "eslint" },
            state: "out-of-date",
            file: repoPathOf("hone.eslint.ts"),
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
      excludeEntriesEditor: { remove: vi.fn<ExcludeEntriesEditor["remove"]>() },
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
    const input = createOutOfDateProjectionInput({
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
    });

    const pruned = await runVersionTwoPruneDebt({
      ...input,
      forfeiture: undefined,
      projectCommand: PROJECT_COMMAND,
      settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
      excludeEntriesEditor: { remove: vi.fn<ExcludeEntriesEditor["remove"]>() },
    });

    expect({
      pruned,
      storesOpened: vi.mocked(input.recordsStoreOf).mock.calls,
      sourcesOpened: vi.mocked(input.recordsSourceFor).mock.calls,
    }).toEqual({
      pruned: {
        outcome: "failed",
        error: {
          context: "shared",
          failure: {
            kind: "projection-stale",
            problem: {
              scope: "projection",
              engine: { name: "eslint" },
              state: "out-of-date",
              file: repoPathOf("hone.eslint.ts"),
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

describe("runVersionTwoPruneDebt, an exclude entry matching no tracked file", () => {
  it("removes the entry from the settings file and gives it back beside the pruned debt", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const input = createOutOfDateProjectionInput({
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
    });
    const settingsText: SettingsText = {
      read: vi
        .fn<SettingsText["read"]>()
        .mockReturnValue({ outcome: "ok", value: '{ "exclude": ["dist"] }' }),
      write: vi.fn<SettingsText["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
    };

    const pruned = await runVersionTwoPruneDebt({
      ...input,
      stages: {
        ...input.stages,
        tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
          outcome: "ok",
          value: {
            tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
            nestedRepositories: [],
            unmatchedExcludes: [repoPathOf("dist")],
          },
        }),
        engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
          outcome: "ok",
          value: [{ ...OUT_OF_DATE_ESLINT_RUN, projection: "current" }],
        }),
      },
      forfeiture: undefined,
      projectCommand: PROJECT_COMMAND,
      settingsText,
      excludeEntriesEditor: {
        remove: vi.fn<ExcludeEntriesEditor["remove"]>().mockReturnValue('{ "exclude": [] }'),
      },
    });

    expect(pruned).toEqual({
      outcome: "ok",
      value: {
        debts: { removed: [], recounted: [], unraised: [] },
        records: [],
        excludes: [repoPathOf("dist")],
        base: { measured: "no", base: { state: "not-given" } },
      },
    });
    expect(vi.mocked(settingsText.write).mock.calls).toEqual([[{ text: '{ "exclude": [] }' }]]);
  });
});

describe("runVersionTwoPruneDebt, no-new-findings without a landing commit", () => {
  it("refuses with landing-revision-required and runs no engine", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const input = createOutOfDateProjectionInput({
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
    });

    const pruned = await runVersionTwoPruneDebt({
      ...input,
      forfeiture: "no-new-findings",
      projectCommand: PROJECT_COMMAND,
      settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
      excludeEntriesEditor: { remove: vi.fn<ExcludeEntriesEditor["remove"]>() },
    });

    expect(pruned).toEqual({
      outcome: "failed",
      error: { context: "shared", failure: { kind: "landing-revision-required" } },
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
    const input = createOutOfDateProjectionInput({
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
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
      error: { context: "shared", failure: { kind: "landing-revision-required" } },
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
    const input = createCatalogueFailingInput({
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
    });

    const authorised = runVersionTwoAuthorise({
      ...input,
      intent: "add",
      authorising: AUTHORISING,
    });

    expect(authorised).toEqual({ outcome: "failed", error: SETTINGS_ABSENT });
    expect(input.recordsSourceFor).not.toHaveBeenCalled();
  });

  it("reads the records against the catalogue with the team's symptoms, without reading the run's records", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const teamSymptom: Symptom = {
      ruleSet: acme,
      name: "team-cast",
      title: "Team cast",
      seen: "A cast.",
      mayIndicate: [],
      breachUsuallySits: "in the unit",
      recipes: [],
      correctUses: [],
    };
    const base = createOutOfDateProjectionInput({
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
    });
    const settings = base.stages.settings({ catalogue: CATALOGUE });
    assert(settings.outcome === "ok");
    const recordsSourceFor = vi.fn<RecordsSourceFor>().mockReturnValue({
      read: vi.fn().mockReturnValue({
        outcome: "failed",
        error: { kind: "not-a-records-file", file: repoPathOf("hone-records/x") },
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
            externalCatalogues: [
              { ruleSet: acme, catalogue: { ...CATALOGUE, symptoms: [teamSymptom] } },
            ],
          },
        }),
      },
      recordsSourceFor,
      intent: "add",
      authorising: { ...AUTHORISING, answers: { ruleSet: acme, name: "team-cast" } },
    });

    expect(recordsSourceFor).toHaveBeenCalledExactlyOnceWith({
      catalogue: { ...CATALOGUE, symptoms: [teamSymptom] },
    });
    expect(base.stages.records).not.toHaveBeenCalled();
  });
});

const createCountedDebt = (request: { readonly findings: number }): PlacedRecord => ({
  ...DEBT_ON_BASKET,
  record: { ...DEBT_ON_BASKET.record, findings: request.findings },
});

const SPLIT_SITE_RECORDED = {
  ruleSet: TOOL_RULE_SET,
  address: CAST_ADDRESS,
  file: MOVED_BASKET,
  effect: "recorded",
  findings: 1,
};

const SPLIT_LANDINGS: readonly { readonly landing: number }[] = [{ landing: 1 }, { landing: 0 }];

describe("runVersionTwoRecordDebt, a split under no-new-findings", () => {
  it.each(SPLIT_LANDINGS)(
    "records the new file's site whatever the landing total of $landing across the changed files",
    async ({ landing }) => {
      const repoRoot = createAbsoluteRoot(REPO_ROOT);
      assert(repoRoot.outcome === "ok");
      const recordsFolder = createRepoPath("hone-records");
      assert(recordsFolder.outcome === "ok");
      const landingRevisionCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
      assert(landingRevisionCommit.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const input = createRenameAnsweringInput({
        edition: firstEdition.value,
        repoRoot: repoRoot.value,
        recordsFolder: recordsFolder.value,
      });
      const counted = createCountedDebt({ findings: landing });
      const records: RecordsReading = {
        ...RENAME_RECORDS,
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
          settings: vi
            .fn<VersionTwoStages["settings"]>()
            .mockReturnValue({ outcome: "ok", value: settings }),
          records: vi
            .fn<VersionTwoStages["records"]>()
            .mockReturnValue({ outcome: "ok", value: records }),
          renamed: vi
            .fn<VersionTwoStages["renamed"]>()
            .mockReturnValue({ measured: "yes", renamed: new Map() }),
          touched: vi.fn<VersionTwoStages["touched"]>().mockReturnValue({
            measured: "pinned-ancestor",
            paths: new Set([BASKET, MOVED_BASKET]),
            landingRevision: landingRevisionCommit.value,
          }),
        },
        requested: { kind: "given", base: { kind: "target", target: "origin/main" } },
        leave: [],
        projectCommand: PROJECT_COMMAND,
      });

      expect(recorded).toMatchObject({
        outcome: "ok",
        value: {
          outcomes: [SPLIT_SITE_RECORDED],
        },
      });
    },
  );
});

describe("runVersionTwoRecordDebt, a pair the landing held file-wide under no-new-findings", () => {
  it("writes the count the run answers, which the comparison baselined", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const landingRevisionCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(landingRevisionCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
    });
    const counted: PlacedRecord = {
      place: DEBT_ON_BASKET.place,
      record: { ...DEBT_ON_BASKET.record, file: MOVED_BASKET, findings: 0 },
    };
    const records: RecordsReading = { ...RENAME_RECORDS, records: [counted] };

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
        reads: () => FILE_WIDE_LANDING_READS,
        records: vi
          .fn<VersionTwoStages["records"]>()
          .mockReturnValue({ outcome: "ok", value: records }),
        touched: vi.fn<VersionTwoStages["touched"]>().mockReturnValue({
          measured: "pinned-ancestor",
          paths: new Set([MOVED_BASKET]),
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

describe("runVersionTwoPruneDebt, a pair the landing held file-wide under no-new-findings", () => {
  it("raises the count to what the run answers, which the comparison baselined", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const landingRevisionCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(landingRevisionCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
    });
    const counted: PlacedRecord = {
      place: DEBT_ON_BASKET.place,
      record: { ...DEBT_ON_BASKET.record, file: MOVED_BASKET, findings: 0 },
    };
    const records: RecordsReading = { ...RENAME_RECORDS, records: [counted] };

    const pruned = await runVersionTwoPruneDebt({
      ...input,
      stages: {
        ...input.stages,
        reads: () => FILE_WIDE_LANDING_READS,
        records: vi
          .fn<VersionTwoStages["records"]>()
          .mockReturnValue({ outcome: "ok", value: records }),
        touched: vi.fn<VersionTwoStages["touched"]>().mockReturnValue({
          measured: "pinned-ancestor",
          paths: new Set([MOVED_BASKET]),
          landingRevision: landingRevisionCommit.value,
        }),
      },
      recordsEditor: {
        ...input.recordsEditor,
        documentsWithRemoved: vi
          .fn<RecordsEditor["documentsWithRemoved"]>()
          .mockReturnValue({ outcome: "ok", value: { write: [], remove: [] } }),
      },
      requested: { kind: "given", base: { kind: "target", target: "origin/main" } },
      forfeiture: "no-new-findings",
      projectCommand: PROJECT_COMMAND,
      settingsText: { read: vi.fn<SettingsText["read"]>(), write: vi.fn<SettingsText["write"]>() },
      excludeEntriesEditor: { remove: vi.fn<ExcludeEntriesEditor["remove"]>() },
    });
    assert(pruned.outcome === "ok", "prune-debt completes");

    expect(pruned.value.debts.recounted).toEqual([
      { place: counted.place, debt: counted.record, findings: 1 },
    ]);
  });
});

describe("the records folder the input hands in", () => {
  it("records the run's new debt in that folder", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const landingRevisionCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(landingRevisionCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
    });
    const counted = createCountedDebt({ findings: 1 });
    const records: RecordsReading = {
      ...RENAME_RECORDS,
      records: [counted],
      base: { measured: "yes", placements: [counted] },
    };
    const settings: NamedSettingsReading = {
      ...createRenameSettings(firstEdition.value),
      runSettings: { reportOutput: "actionable", assessment: { forfeiture: "no-new-findings" } },
    };
    const stages: VersionTwoStages = {
      ...input.stages,
      settings: () => ({ outcome: "ok", value: settings }),
      records: () => ({ outcome: "ok", value: records }),
      renamed: () => ({ measured: "yes", renamed: new Map() }),
      touched: () => ({
        measured: "pinned-ancestor",
        paths: new Set([BASKET, MOVED_BASKET]),
        landingRevision: landingRevisionCommit.value,
      }),
    };

    await runVersionTwoRecordDebt({
      ...input,
      stages,
      recordsReader: { recordsReadingOf: () => ({ outcome: "ok", value: records }) },
      requested: { kind: "given", base: { kind: "target", target: "origin/main" } },
      leave: [],
      projectCommand: PROJECT_COMMAND,
    });
    const added = vi.mocked(input.recordsEditor.documentsWithAdded).mock.calls;

    expect(added).toMatchObject([
      [{ additions: [{ file: "config/records/debt/claimed-type.json" }] }],
    ]);
  });

  it("authorises a location in that folder", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      recordsFolder: recordsFolder.value,
    });

    runVersionTwoAuthorise({
      ...input,
      recordsReader: { recordsReadingOf: () => ({ outcome: "ok", value: RENAME_RECORDS }) },
      intent: "add",
      authorising: { ...AUTHORISING, answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type" } },
    });
    const added = vi.mocked(input.recordsEditor.documentsWithAdded).mock.calls;

    expect(added).toMatchObject([
      [{ additions: [{ file: "config/records/authorised-locations/claimed-type.json" }] }],
    ]);
  });
});
