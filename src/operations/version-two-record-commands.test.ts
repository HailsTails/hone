import { assert, describe, expect, it, vi } from "vitest";

import type { AuthoriseRequest } from "../application/ports/authorising.ts";
import type { BaseReads } from "../application/ports/base-reads.ts";
import type { NamedEngineRun } from "../application/ports/engine/engine-run.ts";
import type { RecordsEditor } from "../application/ports/records/records-editor.ts";
import type { RecordsReader } from "../application/ports/records/records-reader.ts";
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
import type { DecidedDebtEffect } from "../domain/records/debt/debt-effects.ts";
import type { PlacedRecord, RecordsReading } from "../domain/records/hone-records/hone-record.ts";
import type { RunLoadFailure } from "../domain/report/run-load-failure.ts";
import type { AbsolutePath } from "../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../domain/repository/absolute-path.ts";
import { createCommit } from "../domain/repository/commit.ts";
import type { RepoPath } from "../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../domain/repository/repo-path.ts";
import type { ResolvedBase } from "../domain/repository/resolved-base.ts";
import { TOOL_RULE_SET } from "../domain/rule-set/clause-address.ts";
import { createEdition } from "../domain/rule-set/create-edition.ts";
import type { Edition } from "../domain/rule-set/edition-types.ts";
import { ruleSetNameOf } from "../domain/rule-set/rule-set-name-of.ts";
import type { CheckBinding } from "../domain/runner/check-binding.ts";
import type { CheckMeasurement } from "../domain/runner/check-observations.ts";
import { DEFAULT_CONVENTIONS } from "../domain/settings/conventions.ts";
import { everyOk } from "../domain/settings/every-ok.ts";
import {
  type RecordsSourceFor,
  type VersionTwoRecordInput,
  versionTwoAuthoriseOf,
  runVersionTwoPruneDebt,
  runVersionTwoRecordDebt,
} from "./version-two-record-commands.ts";

const SOURCE = "src/a.ts";

const AUTHORISING = {
  answers: { ruleSet: "hone", name: "CD#CD-1#any-cast" },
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
  context: "shared",
  failure: { kind: "config-absent", repo: "/repo" },
};

const REPO_ROOT = "/repo";

const createCatalogueFailingInput = (repoRoot: AbsolutePath): VersionTwoRecordInput => ({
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
  repoRoot,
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
    const input = createCatalogueFailingInput(repoRoot.value);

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

const PROJECTION_FILE = "hone.eslint.ts";

const DIST = "dist";

const createOutOfDateEslintRun = (projectionFile: RepoPath): NamedEngineRun => ({
  mechanism: "eslint",
  hits: [],
  nativeExceptions: [],
  coverableKinds: [],
  projection: "out-of-date",
  projectionFile,
  coverage: { kind: "scoped", candidateFiles: [], inapplicable: [] },
  comparedOutputs: [],
  slices: [],
  measured: [],
  nestedConfigurations: [],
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
  notes: [],
};

const createStubInput = (request: {
  readonly repoRoot: AbsolutePath;
  readonly runs: readonly NamedEngineRun[];
}): VersionTwoRecordInput => ({
  ...createCatalogueFailingInput(request.repoRoot),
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
      landing: vi.fn<BaseReads["landing"]>().mockResolvedValue([]),
    }),
    records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({
      outcome: "ok",
      value: {
        records: [],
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
      },
    }),
    engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
      outcome: "ok",
      value: request.runs,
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

const createOutOfDateProjectionInput = (request: {
  readonly repoRoot: AbsolutePath;
  readonly projectionFile: RepoPath;
}): VersionTwoRecordInput =>
  createStubInput({
    repoRoot: request.repoRoot,
    runs: [createOutOfDateEslintRun(request.projectionFile)],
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

const BASKET = "src/basket.ts";

const MOVED = "src/basket/basket.ts";

const DEBT = "hone-records/debt/claimed-type.json";

type RenameFiles = {
  readonly basket: RepoPath;
  readonly movedBasket: RepoPath;
  readonly debtFile: RepoPath;
};

const createDebtOnBasket = (files: RenameFiles) =>
  ({
    place: { file: files.debtFile, index: 0 },
    record: {
      kind: "debt",
      symptom: CLAIMED_TYPE,
      reach: { reaches: "one-check", check: CAST_CHECK },
      file: files.basket,
      holding: { held: "stated" },
    },
  }) satisfies PlacedRecord;

const createCountedDebt = (files: RenameFiles): PlacedRecord => {
  const debtOnBasket = createDebtOnBasket(files);
  return {
    place: debtOnBasket.place,
    record: { ...debtOnBasket.record, file: files.movedBasket, findings: 3 },
  };
};

const CAST_ADDRESS = "claimed-type#cast-expressions";

const createMovedBasketMeasurement = (movedBasket: RepoPath): CheckMeasurement => ({
  check: CAST_ADDRESS,
  file: movedBasket,
});

const createCastInMovedBasketRun = (movedBasket: RepoPath): NamedEngineRun => ({
  mechanism: "walker",
  hits: [
    {
      ...createMovedBasketMeasurement(movedBasket),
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
  measured: [createMovedBasketMeasurement(movedBasket)],
  nestedConfigurations: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
});

const createHeldDocuments = (debtFile: RepoPath) => [
  { file: debtFile, document: { version: 2, records: [] } },
];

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

const createRenameRecords = (files: RenameFiles): RecordsReading => {
  const debtOnBasket = createDebtOnBasket(files);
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
  readonly files: RenameFiles;
}): VersionTwoRecordInput => {
  const input = createStubInput({ repoRoot: request.repoRoot, runs: [] });
  const renameRecords = createRenameRecords(request.files);
  const heldDocuments = createHeldDocuments(request.files.debtFile);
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
          tree: { tracked: [request.files.movedBasket], unchecked: [], declaredConfigRoots: [] },
          nestedRepositories: [],
          unmatchedExcludes: [],
        },
      }),
      records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({
        outcome: "ok",
        value: renameRecords,
      }),
      engines: vi
        .fn<VersionTwoStages["engines"]>()
        .mockResolvedValue({ outcome: "ok", value: [createCastInMovedBasketRun(request.files.movedBasket)] }),
      renamed: vi.fn<VersionTwoStages["renamed"]>().mockReturnValue({
        measured: "yes",
        renamed: new Map([
          [request.files.movedBasket, { basePath: request.files.basket, content: "unchanged" }],
        ]),
      }),
    },
    recordsSourceFor: vi.fn<RecordsSourceFor>().mockReturnValue({
      read: vi.fn().mockReturnValue({ outcome: "ok", value: heldDocuments }),
    }),
    recordsStoreOf: vi
      .fn<RecordsStoreOf>()
      .mockReturnValue({ apply: vi.fn().mockReturnValue({ outcome: "ok", value: undefined }) }),
    recordsReader: {
      recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
        outcome: "ok",
        value: renameRecords,
      }),
    },
    recordsEditor: {
      ...input.recordsEditor,
      documentsWithRepointed: vi
        .fn<RecordsEditor["documentsWithRepointed"]>()
        .mockReturnValue({ outcome: "ok", value: heldDocuments }),
      documentsWithAdded: vi.fn().mockReturnValue({ outcome: "ok", value: [] }),
      mapRecountsToDocuments: vi
        .fn<RecordsEditor["mapRecountsToDocuments"]>()
        .mockReturnValue({ outcome: "ok", value: [] }),
    },
  };
};

describe("runVersionTwoRecordDebt, debt the run answers across a rename", () => {
  it("repoints the debt held at the file's path in the base to the path git sees it renamed to, recording nothing and writing the count it was missing", async () => {
    const paths = everyOk({ entries: [BASKET, MOVED, DEBT] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [basket, movedBasket, debtFile] = paths.value;
    const files = { basket, movedBasket, debtFile };
    const debtOnBasket = createDebtOnBasket(files);
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      files,
    });

    const recorded = await runVersionTwoRecordDebt({
      ...input,
      leave: [],
      projectCommand: PROJECT_COMMAND,
    });

    expect(recorded).toEqual({
      outcome: "ok",
      value: {
        base: { measured: "no", base: { state: "not-given" } },
        outcomes: [],
        moved: [{ place: debtOnBasket.place, file: movedBasket }],
        increased: [],
        unraised: [],
        recounted: [
          {
            place: debtOnBasket.place,
            debt: {
              kind: "debt",
              symptom: CLAIMED_TYPE,
              reach: { reaches: "one-check", check: CAST_CHECK },
              file: movedBasket,
              holding: { held: "stated" },
            },
            findings: 1,
          },
        ],
      },
    });
  });

  it("hands the editor the documents and the path git sees the held debt renamed to", async () => {
    const paths = everyOk({ entries: [BASKET, MOVED, DEBT] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [basket, movedBasket, debtFile] = paths.value;
    const files = { basket, movedBasket, debtFile };
    const heldDocuments = createHeldDocuments(debtFile);
    const debtOnBasket = createDebtOnBasket(files);
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      files,
    });

    await runVersionTwoRecordDebt({
      ...input,
      leave: [],
      projectCommand: PROJECT_COMMAND,
    });

    const repointed = vi.mocked(input.recordsEditor.documentsWithRepointed).mock.calls;

    expect(repointed).toEqual([
      [
        {
          documents: heldDocuments,
          repointings: [{ place: debtOnBasket.place, file: movedBasket }],
        },
      ],
    ]);
  });
});

describe("runVersionTwoRecordDebt, debt the run answers fewer findings with", () => {
  it("lowers the over-counted debt with no new finding to record, recording nothing", async () => {
    const paths = everyOk({ entries: [BASKET, MOVED, DEBT] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [basket, movedBasket, debtFile] = paths.value;
    const files = { basket, movedBasket, debtFile };
    const heldDocuments = createHeldDocuments(debtFile);
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      files,
    });
    const counted = createCountedDebt(files);
    const records: RecordsReading = {
      records: [counted],
      refused: [],
      notes: [],
      base: { measured: "yes", placements: [counted] },
    };
    const mapRecountsToDocuments = vi
      .fn<RecordsEditor["mapRecountsToDocuments"]>()
      .mockReturnValue({ outcome: "ok", value: heldDocuments });

    const recorded = await runVersionTwoRecordDebt({
      ...input,
      stages: {
        ...input.stages,
        records: vi
          .fn<VersionTwoStages["records"]>()
          .mockReturnValue({ outcome: "ok", value: records }),
        renamed: vi
          .fn<VersionTwoStages["renamed"]>()
          .mockReturnValue({ measured: "yes", renamed: new Map() }),
      },
      recordsReader: {
        recordsReadingOf: vi
          .fn<RecordsReader["recordsReadingOf"]>()
          .mockReturnValue({ outcome: "ok", value: records }),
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
          recounted: [{ place: counted.place, debt: counted.record, findings: 1 }],
          unraised: [],
          increased: [],
        },
      },
      recounts: [
        [{ documents: heldDocuments, recounts: [{ place: counted.place, findings: 1 }] }],
      ],
    });
  });
});

describe("runVersionTwoPruneDebt, debt the run answers fewer findings with", () => {
  it("recounts the debt against the run's touched set, removing nothing", async () => {
    const paths = everyOk({ entries: [BASKET, MOVED, DEBT] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [basket, movedBasket, debtFile] = paths.value;
    const files = { basket, movedBasket, debtFile };
    const heldDocuments = createHeldDocuments(debtFile);
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      files,
    });
    const countedDebt = createCountedDebt(files);
    const records: RecordsReading = {
      records: [countedDebt],
      refused: [],
      notes: [],
      base: { measured: "yes", placements: [countedDebt] },
    };
    const touched = vi
      .fn<VersionTwoStages["touched"]>()
      .mockReturnValue({ measured: "yes", paths: new Set() });
    const mapRecountsToDocuments = vi
      .fn<RecordsEditor["mapRecountsToDocuments"]>()
      .mockReturnValue({ outcome: "ok", value: heldDocuments });

    const pruned = await runVersionTwoPruneDebt({
      ...input,
      stages: {
        ...input.stages,
        records: vi
          .fn<VersionTwoStages["records"]>()
          .mockReturnValue({ outcome: "ok", value: records }),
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
        debts: { removed: [], recounted: [{ place: countedDebt.place, debt: countedDebt.record, findings: 1 }], unraised: [] },
        records: [],
        excludes: [],
      },
    });
  });
});

describe("runVersionTwoRecordDebt, against a given base", () => {
  it("resolves the base it is given, follows renames from it and measures the touched set from it", async () => {
    const paths = everyOk({ entries: [BASKET, MOVED, DEBT] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [basket, movedBasket, debtFile] = paths.value;
    const files = { basket, movedBasket, debtFile };
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const measuredCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(measuredCommit.outcome === "ok");

    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      files,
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

  it("refuses to record with no base option and no target key, running no engine", async () => {
    const paths = everyOk({ entries: [BASKET, MOVED, DEBT] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [basket, movedBasket, debtFile] = paths.value;
    const files = { basket, movedBasket, debtFile };
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      files,
    });

    const recorded = await runVersionTwoRecordDebt({
      ...input,
      requested: { kind: "configured", fallback: { kind: "none" } },
      leave: [],
      projectCommand: PROJECT_COMMAND,
    });

    expect({ recorded, engines: vi.mocked(input.stages.engines).mock.calls }).toEqual({
      recorded: {
        outcome: "failed",
        error: {
          context: "change",
          failure: { kind: "base-required" },
        },
      },
      engines: [],
    });
  });
});

describe("runVersionTwoPruneDebt, against a given base", () => {
  it("resolves the base it is given and measures the touched set from it", async () => {
    const paths = everyOk({ entries: [BASKET, MOVED, DEBT] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [basket, movedBasket, debtFile] = paths.value;
    const files = { basket, movedBasket, debtFile };
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const measuredCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(measuredCommit.outcome === "ok");

    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      files,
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
      landing: vi.fn<BaseReads["landing"]>().mockResolvedValue([]),
    };
    const stages: VersionTwoStages = {
      ...input.stages,
      reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue(reads),
      records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({
        outcome: "ok",
        value: { records: [], refused: [], notes: [], base: { measured: "yes", placements: [] } },
      }),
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
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const input = createOutOfDateProjectionInput({
      repoRoot: repoRoot.value,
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
        context: "shared",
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
    const input = createCatalogueFailingInput(repoRoot.value);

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
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const input = createOutOfDateProjectionInput({
      repoRoot: repoRoot.value,
      projectionFile: projectionFile.value,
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

describe("runVersionTwoPruneDebt, an exclude entry matching no tracked file", () => {
  it("removes the entry from the settings file and gives it back beside the pruned debt", async () => {
    const paths = everyOk({ entries: [PROJECTION_FILE, DIST] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [projectionFile, dist] = paths.value;
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const input = createOutOfDateProjectionInput({ repoRoot: repoRoot.value, projectionFile });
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
            unmatchedExcludes: [dist],
          },
        }),
        engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
          outcome: "ok",
          value: [{ ...createOutOfDateEslintRun(projectionFile), projection: "current" }],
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
        excludes: [dist],
        base: { measured: "no", base: { state: "not-given" } },
      },
    });
    expect(vi.mocked(settingsText.write).mock.calls).toEqual([[{ text: '{ "exclude": [] }' }]]);
  });
});

describe("runVersionTwoPruneDebt, no-new-findings without a landing commit", () => {
  it("refuses with landing-revision-required and runs no engine", async () => {
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const input = createOutOfDateProjectionInput({
      repoRoot: repoRoot.value,
      projectionFile: projectionFile.value,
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
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const input = createOutOfDateProjectionInput({
      repoRoot: repoRoot.value,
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
      error: { context: "shared", failure: { kind: "landing-revision-required" } },
    });
    expect(input.stages.engines).not.toHaveBeenCalled();
  });
});

describe("versionTwoAuthoriseOf", () => {
  it("gives the catalogue's load failure and reads no records", () => {
    const source = createRepoPath(SOURCE);
    assert(source.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const input = createCatalogueFailingInput(repoRoot.value);

    const authorised = versionTwoAuthoriseOf({
      ...input,
      intent: "add",
      authorising: { ...AUTHORISING, file: source.value },
    });

    expect(authorised).toEqual({ outcome: "failed", error: SETTINGS_ABSENT });
    expect(input.recordsSourceFor).not.toHaveBeenCalled();
  });

  it("reads the records against the catalogue with the team's symptoms, without reading the run's records", () => {
    const paths = everyOk({
      entries: [PROJECTION_FILE, "hone-records/x", SOURCE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [projectionFile, notes, source] = paths.value;
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const acme = { name: ruleSetNameOf("acme") };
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
      projectionFile,
    });
    const settings = base.stages.settings({ catalogue: CATALOGUE });
    assert(settings.outcome === "ok");
    const recordsSourceFor = vi.fn<RecordsSourceFor>().mockReturnValue({
      read: vi.fn().mockReturnValue({
        outcome: "failed",
        error: { kind: "not-a-records-file", file: notes },
      }),
    });

    versionTwoAuthoriseOf({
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
      authorising: { ...AUTHORISING, file: source, answers: { ruleSet: acme, name: "team-cast" } },
    });

    expect(recordsSourceFor).toHaveBeenCalledExactlyOnceWith({
      catalogue: { ...CATALOGUE, symptoms: [teamSymptom] },
    });
    expect(base.stages.records).not.toHaveBeenCalled();
  });
});

const SPLIT_LANDINGS: readonly { readonly landing: number; readonly effect: DecidedDebtEffect }[] =
  [
    { landing: 1, effect: { effect: "recorded", findings: 1 } },
    { landing: 0, effect: { effect: "touched", of: "finding" } },
  ];

describe("runVersionTwoRecordDebt, a split under no-new-findings", () => {
  it.each(SPLIT_LANDINGS)(
    "judges the new file's site against a landing total of $landing across the changed files",
    async ({ landing, effect }) => {
      const paths = everyOk({ entries: [BASKET, MOVED, DEBT] as const, resolve: createRepoPath });
      assert(paths.outcome === "ok");
      const [basket, movedBasket, debtFile] = paths.value;
      const files = { basket, movedBasket, debtFile };
      const repoRoot = createAbsoluteRoot(REPO_ROOT);
      assert(repoRoot.outcome === "ok");
      const landingRevisionCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
      assert(landingRevisionCommit.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const input = createRenameAnsweringInput({
        edition: firstEdition.value,
        repoRoot: repoRoot.value,
        files,
      });
      const debtOnBasket = createDebtOnBasket(files);
      const counted: PlacedRecord = {
        ...debtOnBasket,
        record: { ...debtOnBasket.record, findings: landing },
      };
      const records: RecordsReading = {
        ...createRenameRecords(files),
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
            paths: new Set([basket, movedBasket]),
            landingRevision: landingRevisionCommit.value,
          }),
        },
        recordsReader: {
          recordsReadingOf: vi
            .fn<RecordsReader["recordsReadingOf"]>()
            .mockReturnValue({ outcome: "ok", value: records }),
        },
        requested: { kind: "given", base: { kind: "target", target: "origin/main" } },
        leave: [],
        projectCommand: PROJECT_COMMAND,
      });

      expect(recorded).toMatchObject({
        outcome: "ok",
        value: {
          outcomes: [
            { ruleSet: TOOL_RULE_SET, address: CAST_ADDRESS, file: MOVED, ...effect },
          ],
        },
      });
    },
  );
});

describe("runVersionTwoRecordDebt, a pair the landing held file-wide under no-new-findings", () => {
  it("writes the count the run answers, which the comparison baselined", async () => {
    const paths = everyOk({ entries: [BASKET, MOVED, DEBT] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [basket, movedBasket, debtFile] = paths.value;
    const files = { basket, movedBasket, debtFile };
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const landingRevisionCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(landingRevisionCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      files,
    });
    const debtOnBasket = createDebtOnBasket(files);
    const counted: PlacedRecord = {
      place: debtOnBasket.place,
      record: { ...debtOnBasket.record, file: movedBasket, findings: 0 },
    };
    const records: RecordsReading = { ...createRenameRecords(files), records: [counted] };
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
        reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue({
          records: vi.fn<BaseReads["records"]>(),
          renamed: vi.fn<BaseReads["renamed"]>(),
          changes: vi.fn<BaseReads["changes"]>(),
          comparability: vi.fn<BaseReads["comparability"]>(),
          landing: vi
            .fn<BaseReads["landing"]>()
            .mockResolvedValue([{ check: CAST_ADDRESS, file: movedBasket, landing: "file-wide" }]),
        }),
        records: vi
          .fn<VersionTwoStages["records"]>()
          .mockReturnValue({ outcome: "ok", value: records }),
        touched: vi.fn<VersionTwoStages["touched"]>().mockReturnValue({
          measured: "pinned-ancestor",
          paths: new Set([movedBasket]),
          landingRevision: landingRevisionCommit.value,
        }),
      },
      recordsReader: {
        recordsReadingOf: vi
          .fn<RecordsReader["recordsReadingOf"]>()
          .mockReturnValue({ outcome: "ok", value: records }),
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
    const paths = everyOk({ entries: [BASKET, MOVED, DEBT] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [basket, movedBasket, debtFile] = paths.value;
    const files = { basket, movedBasket, debtFile };
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const landingRevisionCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(landingRevisionCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const input = createRenameAnsweringInput({
      edition: firstEdition.value,
      repoRoot: repoRoot.value,
      files,
    });
    const debtOnBasket = createDebtOnBasket(files);
    const counted: PlacedRecord = {
      place: debtOnBasket.place,
      record: { ...debtOnBasket.record, file: movedBasket, findings: 0 },
    };
    const records: RecordsReading = { ...createRenameRecords(files), records: [counted] };

    const pruned = await runVersionTwoPruneDebt({
      ...input,
      stages: {
        ...input.stages,
        reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue({
          records: vi.fn<BaseReads["records"]>(),
          renamed: vi.fn<BaseReads["renamed"]>(),
          changes: vi.fn<BaseReads["changes"]>(),
          comparability: vi.fn<BaseReads["comparability"]>(),
          landing: vi
            .fn<BaseReads["landing"]>()
            .mockResolvedValue([{ check: CAST_ADDRESS, file: movedBasket, landing: "file-wide" }]),
        }),
        records: vi
          .fn<VersionTwoStages["records"]>()
          .mockReturnValue({ outcome: "ok", value: records }),
        touched: vi.fn<VersionTwoStages["touched"]>().mockReturnValue({
          measured: "pinned-ancestor",
          paths: new Set([movedBasket]),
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
