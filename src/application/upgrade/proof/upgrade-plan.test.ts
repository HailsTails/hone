import { assert, describe, expect, it, vi } from "vitest";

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
import type { ExceptionRecord } from "../../../domain/records/upgrade/discipline-exceptions/exception-record.ts";
import type { HeadRecord } from "../../../domain/records/upgrade/head-records.ts";
import type { RecordInput } from "../../../domain/records/upgrade/records-mapping.ts";
import {
  createVersionOneContent,
  type ToolUpgradeCatalogue,
  type VersionOneClause,
} from "../../../domain/records/upgrade/version-one-clauses.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import {
  createMemberClauseIndex,
  type ClauseIndex,
} from "../../../domain/rule-set/upgrade/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import type { ConsumerSelectionFile } from "../../../domain/settings/upgrade/selection/selection-file.ts";
import type { RecordsFormat } from "../../ports/records/records-format.ts";
import type { CarriedEntry } from "../../ports/records/written-records.ts";
import type { SettingsFileFormat } from "../../ports/settings/settings-file-format.ts";
import type { FileCarveOutRecord } from "../../ports/upgrade/record-answer-oracle.ts";
import type { VersionOneReading } from "../../ports/upgrade/version-one-reading.ts";
import {
  type PlannedProjection,
  type ProjectionFilesOf,
  type UpgradePlanRequest,
  createUpgradePlan,
} from "./upgrade-plan.ts";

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

const SRC_A = "src/a.ts";

const IDS_FILE = "src/adapters/ids.ts";

const SETTINGS_FILE = "hone.config.json";

const RECORDS_FOLDER = "hone-records";

const PROJECTION_FILE = "hone.eslint.mjs";

const SETTINGS_TEXT = "the settings format's text";

const PLANNED_SETTINGS = { file: "hone.config.json", text: SETTINGS_TEXT };

const LAYOUT_TEXT = '{\n    "version": 1\n}';

const createReading = (
  request: Pick<VersionOneReading, "selection" | "heads">,
): VersionOneReading => ({ ...request, stated: [], layoutText: LAYOUT_TEXT });

const settingsFormatWriting = (): Pick<
  SettingsFileFormat,
  "mapSettingsToDocument" | "mapDocumentToText"
> => ({
  mapSettingsToDocument: vi
    .fn<SettingsFileFormat["mapSettingsToDocument"]>()
    .mockReturnValue({ version: 2 }),
  mapDocumentToText: vi
    .fn<SettingsFileFormat["mapDocumentToText"]>()
    .mockReturnValue(SETTINGS_TEXT),
});

const RECORDS_TEXT = "the records format's text";

const recordsFormatWriting = (): RecordsFormat => ({
  mapUpgradedToWritten: ({ document }) => ({ file: document.file, document: document.records }),
  mapDocumentToText: vi.fn<RecordsFormat["mapDocumentToText"]>().mockReturnValue(RECORDS_TEXT),
});

const PLANNED_DEBT = { file: "hone-records/debt/loop-keyword.json", text: RECORDS_TEXT };

const LOOP_DEBT_DOCUMENT = {
  file: "hone-records/debt/loop-keyword.json",
  version: 2,
  records: [
    { kind: "stated-debt", answers: "loop-keyword#loops", file: "src/a.ts", note: "legacy loop" },
  ],
};

const LOOPS_SETTINGS = {
  exclude: [],
  ruleSets: [],
  checks: [
    {
      address: { ruleSet: "hone", check: "loop-keyword#loops" },
      state: { state: "run", engine: "walker" },
    },
  ],
  checkSettings: [],
  forfeiture: "this-run",
  forfeitureOverrides: [],
  reportOutput: "full",
  checkEditions: "pinned",
  eslintConfigLookup: { lookup: "detected" },
  eslintConfigRoots: [],
  eslintProjectionKind: "mjs",
  conventions: {
    conventions: {
      generated: [],
      layers: [],
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      fixtures: [],
      vendored: [],
      casing: [],
    },
    declared: [],
  },
};

const PROJECTION_TEXT = "projection text";

const PLANNED_PROJECTION = { file: PROJECTION_FILE, text: PROJECTION_TEXT };

const NO_PROJECTION: PlannedProjection = { entries: [], projections: [] };

const createProjectionPlan = (request: { readonly file: RepoPath }): PlannedProjection => {
  const planned = { file: request.file, text: PROJECTION_TEXT };
  return { entries: [{ ...planned, kind: "write" }], projections: [planned] };
};

const projecting = (planned: PlannedProjection) =>
  vi.fn<ProjectionFilesOf>().mockResolvedValue({ outcome: "ok", value: planned });

const createPlanRequest = (
  request: Pick<
    UpgradePlanRequest,
    "reading" | "answered" | "versionOne" | "projectionFilesOf" | "settingsFile" | "recordsFolder"
  > &
    Partial<Pick<UpgradePlanRequest, "settingsFormat" | "recordsFormat">>,
): UpgradePlanRequest => ({
  settingsFormat: settingsFormatWriting(),
  recordsFormat: recordsFormatWriting(),
  ...request,
});

const CLAUSE_WIDE_WHY = {
  why: "a loop was written",
  because: "it was quicker",
  evidence: "the commit",
} as const;

const LOOP_KEYWORD_ADDRESS: SymptomAddress = { ruleSet: "hone", name: "loop-keyword" };

const REBINDING_ADDRESS: SymptomAddress = { ruleSet: "hone", name: "rebinding" };

const OUTSIDE_IMPORT_ADDRESS: SymptomAddress = {
  ruleSet: "hone",
  name: "outside-import-past-a-boundary",
};

const OUTSIDE_IMPORT: Symptom = {
  ...LOOP_KEYWORD,
  name: "outside-import-past-a-boundary",
  title: "Outside import past a boundary",
  correctUses: [
    {
      situation: "the adapter for that outside party",
      kind: AUTHORISED_LOCATION_KIND,
      binds: ["outside-party"],
    },
  ],
};

const createSettingsCatalogue = (request: {
  readonly loops: ClauseAddress;
  readonly testBody: ClauseAddress;
  readonly layering: ClauseAddress;
  readonly imports: ClauseAddress;
}) => {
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

  const versionOneClauses: ClauseIndex<VersionOneClause> = createMemberClauseIndex({
    members: [
      {
        clause: request.loops,
        sight: { kind: "one-symptom", symptom: LOOP_KEYWORD_ADDRESS },
        checks: [LOOP_KEYWORD_LOOPS],
      },
      {
        clause: request.testBody,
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
        clause: request.layering,
        sight: { kind: "one-symptom", symptom: REBINDING_ADDRESS },
        checks: [],
      },
    ],
  });

  const tool: ToolUpgradeCatalogue = {
    catalogue: { ...settingsCatalogue, checks: [LOOP_KEYWORD_LOOPS] },
    versionOneClauses,
  };

  return { settingsCatalogue, versionOneClauses, tool };
};

const createImportFixtures = (request: {
  readonly loops: ClauseAddress;
  readonly testBody: ClauseAddress;
  readonly layering: ClauseAddress;
  readonly imports: ClauseAddress;
}) => {
  const settings = createSettingsCatalogue(request);

  const importOrRequire: Check = {
    name: "import-or-require",
    symptom: OUTSIDE_IMPORT,
    page: "outside-import-past-a-boundary/import-or-require.md",
    engines: [ESLINT_ENGINE],
    forms: [],
    findingSpecifics: ["outside-party"],
  };

  const importTool: ToolUpgradeCatalogue = {
    catalogue: {
      ...settings.settingsCatalogue,
      symptoms: [OUTSIDE_IMPORT],
      reviewOnlyChecks: [],
      checks: [importOrRequire],
    },
    versionOneClauses: createMemberClauseIndex({
      members: [
        {
          clause: request.imports,
          sight: { kind: "one-symptom", symptom: OUTSIDE_IMPORT_ADDRESS },
          checks: [importOrRequire],
        },
      ],
    }),
  };

  return { ...settings, importTool };
};

const createIdsLocation = (request: {
  readonly imports: ClauseAddress;
  readonly idsFile: RepoPath;
}): Extract<ExceptionRecord, { readonly kind: "authorised-location" }> => ({
  kind: "authorised-location",
  clause: request.imports,
  mechanism: "eslint",
  file: request.idsFile,
  reason: "the ids adapter",
});

const createReadingFixtures = (request: {
  readonly loops: ClauseAddress;
  readonly testBody: ClauseAddress;
  readonly layering: ClauseAddress;
  readonly imports: ClauseAddress;
  readonly file: RepoPath;
}) => {
  const settings = createImportFixtures(request);

  const selection: ConsumerSelectionFile = {
    version: 1,
    ruleSets: [],
    clauses: createMemberClauseIndex({
      members: [{ clause: request.loops, choice: { state: "run", mechanism: AUDIT } }],
    }),
    exclude: [],
    eslintConfigRoots: [],
    fileExceptionWhyChains: "required",
    reportOutput: "full",
    assessment: { forfeiture: "this-run" },
    clauseSettings: createMemberClauseIndex({ members: [] }),
    checkEditions: "pinned",
  };

  const carveOut: FileCarveOutRecord = {
    kind: "file-carve-out",
    clause: request.loops,
    mechanism: AUDIT,
    file: request.file,
    reason: "legacy loop",
  };

  const carveOutHead: HeadRecord<CarriedEntry> = {
    kind: "file-carve-out",
    record: carveOut,
    entry: {
      kind: "file-carve-out",
      clause: "CD-15#loops",
      file: "src/a.ts",
      reason: "legacy loop",
    },
  };

  const reading = createReading({ selection, heads: [carveOutHead] });

  const findingsOnLoops = {
    kind: "file-carve-out",
    record: carveOut,
    answer: { credit: "findings", checks: [LOOP_KEYWORD_LOOPS] },
  } as const;

  const planDefaults = {
    reading: reading,
    answered: [findingsOnLoops],
    versionOne: createVersionOneContent({ tool: settings.tool, teams: [] }),
  };

  return { ...settings, selection, carveOutHead, reading, planDefaults };
};

const createSettingsFixtures = (request: {
  readonly loops: ClauseAddress;
  readonly testBody: ClauseAddress;
  readonly layering: ClauseAddress;
  readonly imports: ClauseAddress;
  readonly file: RepoPath;
}) => {
  const settings = createReadingFixtures(request);

  const carveOutInput: RecordInput<CarriedEntry> = {
    ...settings.carveOutHead,
    answer: { credit: "findings", checks: [LOOP_KEYWORD_LOOPS] },
  };

  const debtLine = {
    recordKind: "file-carve-out",
    clause: request.loops,
    file: request.file,
    newKind: "debt",
    check: { name: "loops", symptom: { ruleSet: "hone", name: "loop-keyword" } },
    holding: "stated",
  } as const;

  const clauseWideHead = {
    kind: "clause-wide-carve-out",
    record: {
      kind: "clause-wide-carve-out",
      clause: request.loops,
      mechanism: AUDIT,
      reason: "generated code",
      whyChain: {
        whys: [CLAUSE_WIDE_WHY, CLAUSE_WIDE_WHY, CLAUSE_WIDE_WHY, CLAUSE_WIDE_WHY, CLAUSE_WIDE_WHY],
        rootCause: "no rule at the time",
        owner: "the team",
      },
    },
  } as const;

  return { ...settings, carveOutInput, debtLine, clauseWideHead };
};

const createKeptLocation = (request: {
  readonly loops: ClauseAddress;
  readonly file: RepoPath;
}): Extract<ExceptionRecord, { readonly kind: "authorised-location" }> => ({
  kind: "authorised-location",
  clause: request.loops,
  mechanism: AUDIT,
  file: request.file,
  reason: "kept",
});

const IDS_ENTRY = {
  kind: "authorised-location",
  clause: "CD-19#import-boundaries",
  file: "src/adapters/ids.ts",
  reason: "the ids adapter",
} as const;

const PLAN_FILES = { settingsFile: SETTINGS_FILE, recordsFolder: RECORDS_FOLDER, srcA: SRC_A };
const PROJECTED_FILES = { ...PLAN_FILES, projectionFile: PROJECTION_FILE };

describe("createUpgradePlan", () => {
  it("plans a clause-wide carve-out with its check running, and the file carve-out on its clause as debt", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const imports = createClauseAddress("CD-19#import-boundaries");
    assert(imports.outcome === "ok");
    assert(areRepoPaths(PROJECTED_FILES));
    const { projectionFile, srcA, ...destinations } = PROJECTED_FILES;
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      imports: imports.value,
      file: srcA,
    });
    const projectionFilesOf = projecting(createProjectionPlan({ file: projectionFile }));
    const settingsFormat = settingsFormatWriting();

    const planned = await createUpgradePlan(
      createPlanRequest({
        ...fixtures.planDefaults,
        ...destinations,
        projectionFilesOf,
        settingsFormat,
        reading: createReading({
          selection: {
            ...fixtures.selection,
            clauseSettings: createMemberClauseIndex({
              members: [{ clause: loops.value, values: { edition: "1" } }],
            }),
          },
          heads: [fixtures.clauseWideHead, fixtures.carveOutHead],
        }),
      }),
    );

    expect(planned).toEqual({
      outcome: "ok",
      value: {
        inputs: [fixtures.clauseWideHead, fixtures.carveOutInput],
        lines: [
          {
            recordKind: "clause-wide-carve-out",
            clause: loops.value,
            newKind: "debt-by-file",
            reason: "generated code",
            owner: "the team",
          },
          fixtures.debtLine,
        ],
        files: [PLANNED_SETTINGS, PLANNED_DEBT],
        projected: [PLANNED_PROJECTION],
        projectionEntries: [{ ...PLANNED_PROJECTION, kind: "write" }],
        drops: [],
      },
    });
  });

  it("hands the settings format the settings it kept for the clause-wide carve-out's check", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const imports = createClauseAddress("CD-19#import-boundaries");
    assert(imports.outcome === "ok");
    const repoPaths = PROJECTED_FILES;
    assert(areRepoPaths(repoPaths));
    const { settingsFile, recordsFolder, projectionFile, srcA } = repoPaths;
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      imports: imports.value,
      file: srcA,
    });
    const projectionFilesOf = projecting(createProjectionPlan({ file: projectionFile }));
    const settingsFormat = settingsFormatWriting();

    await createUpgradePlan(
      createPlanRequest({
        ...fixtures.planDefaults,
        settingsFile,
        recordsFolder,
        projectionFilesOf,
        settingsFormat,
        reading: createReading({
          selection: {
            ...fixtures.selection,
            clauseSettings: createMemberClauseIndex({
              members: [{ clause: loops.value, values: { edition: "1" } }],
            }),
          },
          heads: [fixtures.clauseWideHead, fixtures.carveOutHead],
        }),
      }),
    );
    const written = vi.mocked(settingsFormat.mapSettingsToDocument).mock.calls;

    expect(written).toEqual([
      [
        {
          stated: [],
          settings: {
            ...LOOPS_SETTINGS,
            checkSettings: [
              {
                address: { ruleSet: "hone", check: "loop-keyword#loops" },
                values: { edition: "1" },
              },
            ],
          },
        },
      ],
    ]);
  });

  it("hands the records format each records document it planned", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const imports = createClauseAddress("CD-19#import-boundaries");
    assert(imports.outcome === "ok");
    const repoPaths = { ...PROJECTED_FILES, debtFile: "hone-records/debt/loop-keyword.json" };
    assert(areRepoPaths(repoPaths));
    const { settingsFile, recordsFolder, projectionFile, srcA, debtFile } = repoPaths;
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      imports: imports.value,
      file: srcA,
    });
    const projectionFilesOf = projecting(createProjectionPlan({ file: projectionFile }));
    const recordsFormat = {
      mapUpgradedToWritten: vi
        .fn<RecordsFormat["mapUpgradedToWritten"]>()
        .mockReturnValue({ file: debtFile, document: "the records format's document" }),
      mapDocumentToText: vi.fn<RecordsFormat["mapDocumentToText"]>().mockReturnValue(RECORDS_TEXT),
    };

    await createUpgradePlan(
      createPlanRequest({
        ...fixtures.planDefaults,
        settingsFile,
        recordsFolder,
        projectionFilesOf,
        recordsFormat,
        reading: createReading({
          selection: fixtures.selection,
          heads: [fixtures.clauseWideHead, fixtures.carveOutHead],
        }),
      }),
    );
    const formatted = recordsFormat.mapUpgradedToWritten.mock.calls;
    const texted = recordsFormat.mapDocumentToText.mock.calls;

    expect({ formatted, texted }).toEqual({
      formatted: [[{ document: LOOP_DEBT_DOCUMENT }]],
      texted: [[{ document: "the records format's document" }]],
    });
  });

  it("hands the records format every records document it planned, and writes each one's text", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const imports = createClauseAddress("CD-19#import-boundaries");
    assert(imports.outcome === "ok");
    const repoPaths = {
      ...PLAN_FILES,
      debtFile: "hone-records/debt/loop-keyword.json",
      locationFile: "hone-records/authorised-locations/loop-keyword.json",
    };
    assert(areRepoPaths(repoPaths));
    const { srcA, debtFile, locationFile, ...destinations } = repoPaths;
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      imports: imports.value,
      file: srcA,
    });
    const location = createKeptLocation({ loops: loops.value, file: srcA });
    const entry = { kind: "authorised-location", clause: "CD-15#loops" };
    const recordsFormat = {
      mapUpgradedToWritten: vi
        .fn<RecordsFormat["mapUpgradedToWritten"]>()
        .mockReturnValueOnce({ file: debtFile, document: "the debt document" })
        .mockReturnValueOnce({ file: locationFile, document: "the location document" }),
      mapDocumentToText: vi
        .fn<RecordsFormat["mapDocumentToText"]>()
        .mockReturnValueOnce("the debt text")
        .mockReturnValueOnce("the location text"),
    };

    const plan = await createUpgradePlan(
      createPlanRequest({
        ...fixtures.planDefaults,
        ...destinations,
        projectionFilesOf: projecting(NO_PROJECTION),
        recordsFormat,
        reading: {
          ...fixtures.reading,
          heads: [fixtures.carveOutHead, { kind: "authorised-location", record: location, entry }],
        },
        answered: [
          ...fixtures.planDefaults.answered,
          { kind: "authorised-location", record: location, answer: { reach: "whole-clause" } },
        ],
      }),
    );
    assert(plan.outcome === "ok");
    const [, ...recordFiles] = plan.value.files;

    expect(recordFiles).toEqual([
      { file: "hone-records/debt/loop-keyword.json", text: "the debt text" },
      { file: "hone-records/authorised-locations/loop-keyword.json", text: "the location text" },
    ]);
  });

  it("hands the projection each records document as written for the files, writing each once", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const imports = createClauseAddress("CD-19#import-boundaries");
    assert(imports.outcome === "ok");
    const repoPaths = {
      ...PLAN_FILES,
      debtFile: "hone-records/debt/loop-keyword.json",
      locationFile: "hone-records/authorised-locations/loop-keyword.json",
    };
    assert(areRepoPaths(repoPaths));
    const { srcA, debtFile, locationFile, ...destinations } = repoPaths;
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      imports: imports.value,
      file: srcA,
    });
    const location = createKeptLocation({ loops: loops.value, file: srcA });
    const entry = { kind: "authorised-location", clause: "CD-15#loops" };
    const mapUpgradedToWritten = vi
      .fn<RecordsFormat["mapUpgradedToWritten"]>()
      .mockReturnValueOnce({ file: debtFile, document: "the debt document" })
      .mockReturnValueOnce({ file: locationFile, document: "the location document" });
    const projectionFilesOf = projecting(NO_PROJECTION);

    await createUpgradePlan(
      createPlanRequest({
        ...fixtures.planDefaults,
        ...destinations,
        projectionFilesOf,
        recordsFormat: { mapUpgradedToWritten, mapDocumentToText: vi.fn() },
        reading: {
          ...fixtures.reading,
          heads: [fixtures.carveOutHead, { kind: "authorised-location", record: location, entry }],
        },
        answered: [
          ...fixtures.planDefaults.answered,
          { kind: "authorised-location", record: location, answer: { reach: "whole-clause" } },
        ],
      }),
    );
    const [projectionCall] = projectionFilesOf.mock.calls;
    assert.isDefined(projectionCall);
    const [projection] = projectionCall;

    expect(projection.documents).toEqual([
      { file: debtFile, document: "the debt document" },
      { file: locationFile, document: "the location document" },
    ]);
  });

  it("plans the settings at the settings file it is handed, the debt records in the records folder it is handed and the projection for a repository that carries over, naming the projection it planned", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const imports = createClauseAddress("CD-19#import-boundaries");
    assert(imports.outcome === "ok");
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      imports: imports.value,
      file: srcA.value,
    });

    const projectionFilesOf = projecting(createProjectionPlan({ file: projectionFile.value }));

    const settingsFormat = settingsFormatWriting();

    const planned = await createUpgradePlan(
      createPlanRequest({
        ...fixtures.planDefaults,
        settingsFormat,
        settingsFile: settingsFile.value,
        recordsFolder: recordsFolder.value,
        projectionFilesOf,
      }),
    );
    const written = vi.mocked(settingsFormat.mapSettingsToDocument).mock.calls;

    expect({ planned, written }).toEqual({
      planned: {
        outcome: "ok",
        value: {
          inputs: [fixtures.carveOutInput],
          lines: [fixtures.debtLine],
          files: [
            { file: "config/hone.config.json", text: SETTINGS_TEXT },
            { ...PLANNED_DEBT, file: "config/records/debt/loop-keyword.json" },
          ],
          projected: [PLANNED_PROJECTION],
          projectionEntries: [{ ...PLANNED_PROJECTION, kind: "write" }],
          drops: [],
        },
      },
      written: [[{ stated: [], settings: LOOPS_SETTINGS }]],
    });
  });

  it("writes the settings document in the layout of version 1's settings text, stating what version 1 stated", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const imports = createClauseAddress("CD-19#import-boundaries");
    assert(imports.outcome === "ok");
    const settingsFile = createRepoPath(SETTINGS_FILE);
    assert(settingsFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      imports: imports.value,
      file: srcA.value,
    });
    const projectionFilesOf = projecting(createProjectionPlan({ file: projectionFile.value }));
    const settingsFormat = settingsFormatWriting();

    await createUpgradePlan(
      createPlanRequest({
        ...fixtures.planDefaults,
        settingsFormat,
        settingsFile: settingsFile.value,
        recordsFolder: recordsFolder.value,
        projectionFilesOf,
        reading: {
          ...fixtures.reading,
          stated: ["reportOutput", "forfeiture"],
          layoutText: '{\r\n\t"version": 1\r\n}',
        },
      }),
    );
    const documented = vi.mocked(settingsFormat.mapSettingsToDocument).mock.calls;
    const texted = vi.mocked(settingsFormat.mapDocumentToText).mock.calls;

    expect({ documented, texted }).toEqual({
      documented: [[{ stated: ["reportOutput", "forfeiture"], settings: LOOPS_SETTINGS }]],
      texted: [[{ document: { version: 2 }, layoutText: '{\r\n\t"version": 1\r\n}' }]],
    });
  });

  it("plans only the checks version 1 selected, leaving out the checks of an unselected discipline that share a symptom with a selected one", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const imports = createClauseAddress("CD-19#import-boundaries");
    assert(imports.outcome === "ok");
    const repoPaths = PROJECTED_FILES;
    assert(areRepoPaths(repoPaths));
    const { settingsFile, recordsFolder, projectionFile, srcA } = repoPaths;
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      imports: imports.value,
      file: srcA,
    });

    const projectionFilesOf = projecting(createProjectionPlan({ file: projectionFile }));
    const settingsFormat = settingsFormatWriting();

    const planned = await createUpgradePlan(
      createPlanRequest({
        ...fixtures.planDefaults,
        settingsFile,
        recordsFolder,
        projectionFilesOf,
        settingsFormat,
        versionOne: createVersionOneContent({
          teams: [],
          tool: {
            catalogue: fixtures.settingsCatalogue,
            versionOneClauses: fixtures.versionOneClauses,
          },
        }),
      }),
    );
    const written = vi.mocked(settingsFormat.mapSettingsToDocument).mock.calls;

    expect({ planned, written }).toEqual({
      planned: {
        outcome: "ok",
        value: {
          inputs: [fixtures.carveOutInput],
          lines: [fixtures.debtLine],
          files: [PLANNED_SETTINGS, PLANNED_DEBT],
          projected: [PLANNED_PROJECTION],
          projectionEntries: [{ ...PLANNED_PROJECTION, kind: "write" }],
          drops: [],
        },
      },
      written: [[{ stated: [], settings: LOOPS_SETTINGS }]],
    });
  });

  it("carries the declared eslintConfigRoots into the settings it plans, and into the settings the projection is asked over", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const imports = createClauseAddress("CD-19#import-boundaries");
    assert(imports.outcome === "ok");
    const repoPaths = { ...PROJECTED_FILES, packagesRoot: "packages/a" };
    assert(areRepoPaths(repoPaths));
    const { projectionFile, srcA, packagesRoot, ...destinations } = repoPaths;
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      imports: imports.value,
      file: srcA,
    });
    const projectionFilesOf = projecting(createProjectionPlan({ file: projectionFile }));
    const settingsFormat = settingsFormatWriting();
    const settings = { ...LOOPS_SETTINGS, eslintConfigRoots: ["packages/a"] };

    const planned = await createUpgradePlan(
      createPlanRequest({
        ...fixtures.planDefaults,
        ...destinations,
        projectionFilesOf,
        settingsFormat,
        reading: {
          ...fixtures.reading,
          selection: { ...fixtures.selection, eslintConfigRoots: [packagesRoot] },
        },
      }),
    );
    const written = vi.mocked(settingsFormat.mapSettingsToDocument).mock.calls;

    expect({ planned, written }).toEqual({
      planned: {
        outcome: "ok",
        value: {
          inputs: [fixtures.carveOutInput],
          lines: [fixtures.debtLine],
          files: [PLANNED_SETTINGS, PLANNED_DEBT],
          projected: [PLANNED_PROJECTION],
          projectionEntries: [{ ...PLANNED_PROJECTION, kind: "write" }],
          drops: [],
        },
      },
      written: [[{ stated: [], settings }]],
    });
    expect(projectionFilesOf).toHaveBeenCalledExactlyOnceWith({
      settings,
      documents: [
        { file: "hone-records/debt/loop-keyword.json", document: LOOP_DEBT_DOCUMENT.records },
      ],
    });
  });

  it("asks for the projection files over the settings and the record documents it planned", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const imports = createClauseAddress("CD-19#import-boundaries");
    assert(imports.outcome === "ok");
    const settingsFile = createRepoPath(SETTINGS_FILE);
    assert(settingsFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      imports: imports.value,
      file: srcA.value,
    });

    const projectionFilesOf = projecting(createProjectionPlan({ file: projectionFile.value }));

    await createUpgradePlan(
      createPlanRequest({
        ...fixtures.planDefaults,
        settingsFile: settingsFile.value,
        recordsFolder: recordsFolder.value,
        projectionFilesOf,
      }),
    );

    expect(projectionFilesOf).toHaveBeenCalledExactlyOnceWith({
      settings: LOOPS_SETTINGS,
      documents: [
        { file: "hone-records/debt/loop-keyword.json", document: LOOP_DEBT_DOCUMENT.records },
      ],
    });
  });

  it("carries a CD-19 authorised location as one record for each package its clause confined, then one for node modules", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const imports = createClauseAddress("CD-19#import-boundaries");
    assert(imports.outcome === "ok");
    const repoPaths = { ...PLAN_FILES, idsFile: IDS_FILE };
    assert(areRepoPaths(repoPaths));
    const { srcA, idsFile, ...destinations } = repoPaths;
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      imports: imports.value,
      file: srcA,
    });
    const idsLocation = createIdsLocation({ imports: imports.value, idsFile });
    const address = { ruleSet: "hone", check: "outside-import-past-a-boundary#import-or-require" };
    const ids = { kind: "carried", answers: address.check, file: idsFile, carried: IDS_ENTRY };
    const projectionFilesOf = projecting(NO_PROJECTION);

    await createUpgradePlan(
      createPlanRequest({
        ...destinations,
        projectionFilesOf,
        versionOne: createVersionOneContent({ tool: fixtures.importTool, teams: [] }),
        reading: createReading({
          selection: {
            ...fixtures.selection,
            clauses: createMemberClauseIndex({
              members: [{ clause: imports.value, choice: { state: "run", mechanism: "eslint" } }],
            }),
            clauseSettings: createMemberClauseIndex({
              members: [{ clause: imports.value, values: { confinedPackages: ["uuid", "zod"] } }],
            }),
          },
          heads: [{ kind: "authorised-location", record: idsLocation, entry: IDS_ENTRY }],
        }),
        answered: [
          { kind: "authorised-location", record: idsLocation, answer: { reach: "whole-clause" } },
        ],
      }),
    );

    expect(projectionFilesOf).toHaveBeenCalledExactlyOnceWith({
      settings: {
        ...LOOPS_SETTINGS,
        checks: [{ address, state: { state: "run", engine: "eslint" } }],
        checkSettings: [{ address, values: { confinedOutsideDependencies: ["uuid", "zod"] } }],
      },
      documents: [
        {
          file: "hone-records/authorised-locations/outside-import-past-a-boundary.json",
          document: [
            { ...ids, outsideParty: "uuid" },
            { ...ids, outsideParty: "zod" },
            { ...ids, outsideParty: "node:" },
          ],
        },
      ],
    });
  });

  it("refuses to plan when the packages CD-19 confines are not package names", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const imports = createClauseAddress("CD-19#import-boundaries");
    assert(imports.outcome === "ok");
    const repoPaths = { ...PLAN_FILES, idsFile: IDS_FILE };
    assert(areRepoPaths(repoPaths));
    const { settingsFile, recordsFolder, srcA, idsFile } = repoPaths;
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      imports: imports.value,
      file: srcA,
    });

    const idsLocation = createIdsLocation({ imports: imports.value, idsFile });

    const request = createPlanRequest({
      ...fixtures.planDefaults,
      settingsFile,
      recordsFolder,
      projectionFilesOf: projecting(NO_PROJECTION),
      versionOne: createVersionOneContent({ tool: fixtures.importTool, teams: [] }),
      reading: createReading({
        selection: {
          ...fixtures.selection,
          clauses: createMemberClauseIndex({
            members: [{ clause: imports.value, choice: { state: "run", mechanism: "eslint" } }],
          }),
          clauseSettings: createMemberClauseIndex({
            members: [{ clause: imports.value, values: { confinedPackages: [""] } }],
          }),
        },
        heads: [{ kind: "authorised-location", record: idsLocation, entry: IDS_ENTRY }],
      }),
      answered: [
        {
          kind: "authorised-location",
          record: idsLocation,
          answer: { reach: "whole-clause" },
        },
      ],
    });

    const plan = await createUpgradePlan(request);

    expect(plan).toEqual({
      outcome: "failed",
      error: {
        kind: "mapping-refused",
        refusals: [{ kind: "confined-packages-unreadable", clause: "CD-19#import-boundaries" }],
      },
    });
  });

  it("plans no projection file when the engines project none", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const imports = createClauseAddress("CD-19#import-boundaries");
    assert(imports.outcome === "ok");
    const repoPaths = PLAN_FILES;
    assert(areRepoPaths(repoPaths));
    const { settingsFile, recordsFolder, srcA } = repoPaths;
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      imports: imports.value,
      file: srcA,
    });

    const plan = createUpgradePlan(
      createPlanRequest({
        ...fixtures.planDefaults,
        settingsFile,
        recordsFolder,
        projectionFilesOf: projecting(NO_PROJECTION),
      }),
    );

    await expect(plan).resolves.toEqual({
      outcome: "ok",
      value: {
        inputs: [fixtures.carveOutInput],
        lines: [fixtures.debtLine],
        files: [PLANNED_SETTINGS, PLANNED_DEBT],
        projected: [],
        projectionEntries: [],
        drops: [],
      },
    });
  });

  it("plans the optional file exception why chains as a drop, since version 2 has no setting for them", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const imports = createClauseAddress("CD-19#import-boundaries");
    assert(imports.outcome === "ok");
    const repoPaths = PLAN_FILES;
    assert(areRepoPaths(repoPaths));
    const { settingsFile, recordsFolder, srcA } = repoPaths;
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      imports: imports.value,
      file: srcA,
    });

    const plan = await createUpgradePlan(
      createPlanRequest({
        ...fixtures.planDefaults,
        settingsFile,
        recordsFolder,
        projectionFilesOf: projecting(NO_PROJECTION),
        reading: createReading({
          selection: { ...fixtures.selection, fileExceptionWhyChains: "optional" },
          heads: [fixtures.carveOutHead],
        }),
      }),
    );
    assert(plan.outcome === "ok");
    const { drops } = plan.value;

    expect(drops).toEqual([{ kind: "file-exception-why-chains", value: "optional" }]);
  });

  it("refuses when the projection could not be made", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const imports = createClauseAddress("CD-19#import-boundaries");
    assert(imports.outcome === "ok");
    const repoPaths = PLAN_FILES;
    assert(areRepoPaths(repoPaths));
    const { settingsFile, recordsFolder, srcA } = repoPaths;
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      imports: imports.value,
      file: srcA,
    });

    const failed = vi.fn<ProjectionFilesOf>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "projection-failed",
        failure: {
          context: "settings",
          failure: { kind: "unknown-check", address: "names#names" },
        },
      },
    });

    const plan = createUpgradePlan(
      createPlanRequest({
        ...fixtures.planDefaults,
        settingsFile,
        recordsFolder,
        projectionFilesOf: failed,
      }),
    );

    await expect(plan).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "projection-failed",
        failure: {
          context: "settings",
          failure: { kind: "unknown-check", address: "names#names" },
        },
      },
    });
  });

  it("refuses a file carve-out the oracle gave no answer for", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const imports = createClauseAddress("CD-19#import-boundaries");
    assert(imports.outcome === "ok");
    const repoPaths = PLAN_FILES;
    assert(areRepoPaths(repoPaths));
    const { settingsFile, recordsFolder, srcA } = repoPaths;
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      imports: imports.value,
      file: srcA,
    });

    const plan = createUpgradePlan(
      createPlanRequest({
        ...fixtures.planDefaults,
        settingsFile,
        recordsFolder,
        projectionFilesOf: projecting(NO_PROJECTION),
        answered: [],
      }),
    );

    await expect(plan).resolves.toEqual({
      outcome: "failed",
      error: { kind: "carve-out-unanswered", clause: "CD-15#loops", file: "src/a.ts" },
    });
  });

  it("refuses an authorised location the oracle gave no answer for", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const imports = createClauseAddress("CD-19#import-boundaries");
    assert(imports.outcome === "ok");
    const repoPaths = PLAN_FILES;
    assert(areRepoPaths(repoPaths));
    const { settingsFile, recordsFolder, srcA } = repoPaths;
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      imports: imports.value,
      file: srcA,
    });

    const location = createKeptLocation({ loops: loops.value, file: srcA });
    const head: HeadRecord<CarriedEntry> = {
      kind: "authorised-location",
      record: location,
      entry: {
        kind: "authorised-location",
        clause: "CD-15#loops",
        file: "src/a.ts",
        reason: "kept",
      },
    };

    const plan = createUpgradePlan(
      createPlanRequest({
        ...fixtures.planDefaults,
        settingsFile,
        recordsFolder,
        projectionFilesOf: projecting(NO_PROJECTION),
        reading: { ...fixtures.reading, heads: [head] },
        answered: [],
      }),
    );

    await expect(plan).resolves.toEqual({
      outcome: "failed",
      error: { kind: "location-unanswered", clause: "CD-15#loops", file: "src/a.ts" },
    });
  });

  it("refuses with the mapping's own refusal when an authorised location is at a check whose symptom no catalogue holds", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const imports = createClauseAddress("CD-19#import-boundaries");
    assert(imports.outcome === "ok");
    const repoPaths = PLAN_FILES;
    assert(areRepoPaths(repoPaths));
    const { srcA, ...destinations } = repoPaths;
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      imports: imports.value,
      file: srcA,
    });

    const location = createKeptLocation({ loops: loops.value, file: srcA });
    const head: HeadRecord<CarriedEntry> = {
      kind: "authorised-location",
      record: location,
      entry: {
        kind: "authorised-location",
        clause: "CD-15#loops",
        file: "src/a.ts",
        reason: "kept",
      },
    };
    const symptomUnheldTool: ToolUpgradeCatalogue = {
      catalogue: {
        ...fixtures.settingsCatalogue,
        symptoms: [REBINDING],
        checks: [LOOP_KEYWORD_LOOPS],
      },
      versionOneClauses: fixtures.versionOneClauses,
    };

    const planned = await createUpgradePlan(
      createPlanRequest({
        ...fixtures.planDefaults,
        ...destinations,
        projectionFilesOf: projecting(NO_PROJECTION),
        versionOne: createVersionOneContent({ tool: symptomUnheldTool, teams: [] }),
        reading: { ...fixtures.reading, heads: [head] },
        answered: [
          { kind: "authorised-location", record: location, answer: { reach: "whole-clause" } },
        ],
      }),
    );

    expect(planned).toEqual({
      outcome: "failed",
      error: {
        kind: "mapping-refused",
        refusals: [{ kind: "symptom-unheld", symptom: LOOP_KEYWORD_LOOPS.symptom }],
      },
    });
  });

  it("refuses with the settings, confined packages and records refusals together, in that order", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const imports = createClauseAddress("CD-19#import-boundaries");
    assert(imports.outcome === "ok");
    const repoPaths = PLAN_FILES;
    assert(areRepoPaths(repoPaths));
    const { srcA, ...destinations } = repoPaths;
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      imports: imports.value,
      file: srcA,
    });
    const location = createKeptLocation({ loops: layering.value, file: srcA });
    const request = createPlanRequest({
      ...fixtures.planDefaults,
      ...destinations,
      projectionFilesOf: projecting(NO_PROJECTION),
      reading: createReading({
        selection: {
          ...fixtures.selection,
          clauses: createMemberClauseIndex({
            members: [
              { clause: loops.value, choice: { state: "run", mechanism: AUDIT } },
              { clause: layering.value, choice: { state: "run", mechanism: AUDIT } },
            ],
          }),
          clauseSettings: createMemberClauseIndex({
            members: [{ clause: layering.value, values: { confinedPackages: [""] } }],
          }),
        },
        heads: [
          {
            kind: "authorised-location",
            record: location,
            entry: {
              kind: "authorised-location",
              clause: "CD-13#layering",
              file: "src/a.ts",
              reason: "kept",
            },
          },
        ],
      }),
      answered: [
        { kind: "authorised-location", record: location, answer: { reach: "whole-clause" } },
      ],
    });

    const plan = await createUpgradePlan(request);

    expect(plan).toEqual({
      outcome: "failed",
      error: {
        kind: "mapping-refused",
        refusals: [
          { kind: "clause-without-check", clause: "CD-13#layering" },
          { kind: "confined-packages-unreadable", clause: "CD-13#layering" },
          { kind: "clause-without-check", clause: "CD-13#layering" },
        ],
      },
    });
  });

  it("refuses with both the settings' and the records' own refusals when an authorised location's clause has no check", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const imports = createClauseAddress("CD-19#import-boundaries");
    assert(imports.outcome === "ok");
    const repoPaths = PLAN_FILES;
    assert(areRepoPaths(repoPaths));
    const { settingsFile, recordsFolder, srcA } = repoPaths;
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      imports: imports.value,
      file: srcA,
    });

    const entry = {
      kind: "authorised-location",
      clause: "CD-15#loops",
      file: "src/a.ts",
      reason: "the one place",
    } as const;
    const location = { ...entry, clause: loops.value, mechanism: AUDIT, file: srcA };

    const plan = await createUpgradePlan(
      createPlanRequest({
        ...fixtures.planDefaults,
        settingsFile,
        recordsFolder,
        projectionFilesOf: projecting(NO_PROJECTION),
        reading: {
          ...fixtures.reading,
          heads: [{ kind: "authorised-location", record: location, entry }],
        },
        answered: [
          { kind: "authorised-location", record: location, answer: { reach: "whole-clause" } },
        ],
        versionOne: createVersionOneContent({
          tool: {
            catalogue: fixtures.settingsCatalogue,
            versionOneClauses: createMemberClauseIndex({ members: [] }),
          },
          teams: [],
        }),
      }),
    );

    expect(plan).toEqual({
      outcome: "failed",
      error: {
        kind: "mapping-refused",
        refusals: [
          { kind: "clause-without-check", clause: "CD-15#loops" },
          { kind: "clause-without-check", clause: "CD-15#loops" },
        ],
      },
    });
  });
});
