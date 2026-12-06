import { assert, describe, expect, it, vi } from "vitest";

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
import type { ExceptionRecord } from "../../../domain/records/discipline-exceptions/exception-record.ts";
import type { HeadRecord } from "../../../domain/records/upgrade/head-records.ts";
import type { RecordInput, RecordLine } from "../../../domain/records/upgrade/records-mapping.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { clauseIdOf } from "../../../domain/rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../../domain/rule-set/discipline-id-of.ts";
import type { RuleSetCatalogue } from "../../../domain/settings/check-choices.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { ConsumerSelectionFile } from "../../../domain/settings/selection/selection-file.ts";
import type { SettingsFileFormat } from "../../ports/settings/settings-file-format.ts";
import type {
  FileCarveOutRecord,
  RecordAnswered,
} from "../../ports/upgrade/record-answer-oracle.ts";
import type { VersionOneReading } from "../../ports/upgrade/version-one-reading.ts";
import type { PlannedRepoFile } from "./planned-repo-file.ts";
import {
  type PlannedProjection,
  type ProjectionFilesOf,
  type UpgradePlanRequest,
  createUpgradePlan,
} from "./upgrade-plan.ts";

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

const RECORDS_FOLDER = "hone-records";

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

const createCarriedOver = (request: {
  readonly file: RepoPath;
  readonly projection: RepoPath;
  readonly settingsFile: RepoPath;
  readonly recordsFolder: RepoPath;
}) => {
  const carveOut: FileCarveOutRecord = {
    kind: "file-carve-out",
    clause: LOOPS_CLAUSE,
    mechanism: AUDIT,
    file: request.file,
    reason: "legacy loop",
  };
  const head: HeadRecord = {
    kind: "file-carve-out",
    record: carveOut,
    entry: {
      kind: "file-carve-out",
      clause: "CD-15#loops",
      file: "src/a.ts",
      reason: "legacy loop",
    },
  };
  const plannedProjection = { file: request.projection, text: "projection text" };
  return {
    head,
    settingsFile: request.settingsFile,
    recordsFolder: request.recordsFolder,
    reading: { selection: SELECTION, heads: [head] },
    findingsOnLoops: {
      kind: "file-carve-out",
      record: carveOut,
      answer: { credit: "findings", checks: [LOOP_KEYWORD_LOOPS] },
    },
    input: { ...head, answer: { credit: "findings", checks: [LOOP_KEYWORD_LOOPS] } },
    debtLine: {
      recordKind: "file-carve-out",
      clause: LOOPS_CLAUSE,
      file: request.file,
      newKind: "debt",
      check: LOOP_KEYWORD_LOOPS,
      holding: "stated",
    },
    plannedProjection,
    projectionPlan: {
      entries: [{ ...plannedProjection, kind: "write" }],
      projections: [plannedProjection],
    },
  } satisfies {
    readonly head: HeadRecord;
    readonly settingsFile: RepoPath;
    readonly recordsFolder: RepoPath;
    readonly reading: VersionOneReading;
    readonly findingsOnLoops: RecordAnswered;
    readonly input: RecordInput;
    readonly debtLine: RecordLine;
    readonly plannedProjection: PlannedRepoFile;
    readonly projectionPlan: PlannedProjection;
  };
};

const SETTINGS_TEXT = "the settings format's text";

const PLANNED_SETTINGS = { file: "hone.config.json", text: SETTINGS_TEXT };

const settingsFormatWriting = (): Pick<SettingsFileFormat, "textOf"> => ({
  textOf: vi.fn<SettingsFileFormat["textOf"]>().mockReturnValue(SETTINGS_TEXT),
});

const PLANNED_DEBT = {
  file: "hone-records/debt/loop-keyword.json",
  text: '{\n  "version": 2,\n  "records": [\n    {\n      "answers": "loop-keyword#loops",\n      "file": "src/a.ts",\n      "note": "legacy loop"\n    }\n  ]\n}\n',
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
    },
    declared: [],
  },
};

const projecting = (planned: PlannedProjection) =>
  vi.fn<ProjectionFilesOf>().mockResolvedValue({ outcome: "ok", value: planned });

const createPlanRequest = ({
  carried,
  ...overrides
}: Partial<UpgradePlanRequest> & {
  readonly carried: {
    readonly reading: VersionOneReading;
    readonly findingsOnLoops: RecordAnswered;
    readonly projectionPlan: PlannedProjection;
    readonly settingsFile: RepoPath;
    readonly recordsFolder: RepoPath;
  };
}): UpgradePlanRequest => ({
  reading: carried.reading,
  answered: [carried.findingsOnLoops],
  catalogues: CATALOGUES,
  projectionFilesOf: projecting(carried.projectionPlan),
  settingsFormat: settingsFormatWriting(),
  settingsFile: carried.settingsFile,
  recordsFolder: carried.recordsFolder,
  ...overrides,
});

const CLAUSE_WIDE_WHY = {
  why: "a loop was written",
  because: "it was quicker",
  evidence: "the commit",
} as const;

const CLAUSE_WIDE_HEAD = {
  kind: "clause-wide-carve-out",
  record: {
    kind: "clause-wide-carve-out",
    clause: LOOPS_CLAUSE,
    mechanism: AUDIT,
    reason: "generated code",
    whyChain: {
      whys: [CLAUSE_WIDE_WHY, CLAUSE_WIDE_WHY, CLAUSE_WIDE_WHY, CLAUSE_WIDE_WHY, CLAUSE_WIDE_WHY],
      rootCause: "no rule at the time",
      owner: "the team",
    },
  },
} as const;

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

const IMPORTS_CLAUSE = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-19"),
  clause: clauseIdOf("import-boundaries"),
};

const IMPORT_CATALOGUES: readonly RuleSetCatalogue[] = [
  {
    ruleSet: TOOL_RULE_SET,
    catalogue: {
      ...SETTINGS_CATALOGUE,
      symptoms: [OUTSIDE_IMPORT],
      clauses: [
        { clause: IMPORTS_CLAUSE, sight: { kind: "one-symptom", symptom: OUTSIDE_IMPORT } },
      ],
      checks: [
        {
          name: "import-or-require",
          symptom: OUTSIDE_IMPORT,
          page: "outside-import-past-a-boundary/import-or-require.md",
          clause: IMPORTS_CLAUSE,
          engines: [ESLINT_ENGINE],
          forms: [],
          findingSpecifics: ["outside-party"],
        },
      ],
    },
  },
];

const IDS_LOCATION_FIELDS = {
  kind: "authorised-location",
  clause: IMPORTS_CLAUSE,
  mechanism: "eslint",
  reason: "the ids adapter",
} satisfies Omit<Extract<ExceptionRecord, { readonly kind: "authorised-location" }>, "file">;

const IDS_ENTRY = {
  kind: "authorised-location",
  clause: "CD-19#import-boundaries",
  file: "src/adapters/ids.ts",
  reason: "the ids adapter",
} as const;

describe("createUpgradePlan", () => {
  it("plans a clause-wide carve-out with its check running and its settings kept, and the file carve-out on its clause as debt", async () => {
    const paths = everyOk({
      entries: [SRC_A, "hone.eslint.mjs", "hone.config.json", RECORDS_FOLDER] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [srcA, honeEslintMjs, settingsFile, recordsFolder] = paths.value;

    const carried = createCarriedOver({
      file: srcA,
      projection: honeEslintMjs,
      settingsFile,
      recordsFolder,
    });

    const settingsFormat = settingsFormatWriting();

    const planned = await createUpgradePlan(
      createPlanRequest({
        carried,
        settingsFormat,
        reading: {
          selection: { ...SELECTION, clauseSettings: [[LOOPS_CLAUSE, { edition: "1" }]] },
          heads: [CLAUSE_WIDE_HEAD, carried.head],
        },
      }),
    );

    expect({ planned, written: vi.mocked(settingsFormat.textOf).mock.calls }).toEqual({
      planned: {
        outcome: "ok",
        value: {
          inputs: [CLAUSE_WIDE_HEAD, carried.input],
          lines: [
            {
              recordKind: "clause-wide-carve-out",
              clause: LOOPS_CLAUSE,
              newKind: "debt-by-file",
              reason: "generated code",
              owner: "the team",
            },
            carried.debtLine,
          ],
          files: [PLANNED_SETTINGS, PLANNED_DEBT],
          projected: [carried.plannedProjection],
          projectionEntries: [{ ...carried.plannedProjection, kind: "write" }],
        },
      },
      written: [
        [
          {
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
      ],
    });
  });

  it("plans the settings at the settings file it is handed, the debt records in the records folder it is handed and the projection for a repository that carries over, naming the projection it planned", async () => {
    const paths = everyOk({
      entries: [SRC_A, "hone.eslint.mjs", "config/hone.config.json", "config/records"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [srcA, honeEslintMjs, settingsFile, recordsFolder] = paths.value;

    const carried = createCarriedOver({
      file: srcA,
      projection: honeEslintMjs,
      settingsFile,
      recordsFolder,
    });

    const settingsFormat = settingsFormatWriting();
    expect({
      planned: await createUpgradePlan(createPlanRequest({ carried, settingsFormat })),
      written: vi.mocked(settingsFormat.textOf).mock.calls,
    }).toEqual({
      planned: {
        outcome: "ok",
        value: {
          inputs: [carried.input],
          lines: [carried.debtLine],
          files: [
            { file: "config/hone.config.json", text: SETTINGS_TEXT },
            { ...PLANNED_DEBT, file: "config/records/debt/loop-keyword.json" },
          ],
          projected: [carried.plannedProjection],
          projectionEntries: [{ ...carried.plannedProjection, kind: "write" }],
        },
      },
      written: [[{ settings: LOOPS_SETTINGS }]],
    });
  });

  it("plans only the checks version 1 selected, leaving out the checks of an unselected discipline that share a symptom with a selected one", async () => {
    const paths = everyOk({
      entries: [SRC_A, "hone.eslint.mjs", "hone.config.json", RECORDS_FOLDER] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [srcA, honeEslintMjs, settingsFile, recordsFolder] = paths.value;

    const carried = createCarriedOver({
      file: srcA,
      projection: honeEslintMjs,
      settingsFile,
      recordsFolder,
    });

    const settingsFormat = settingsFormatWriting();
    const planned = await createUpgradePlan(
      createPlanRequest({
        carried,
        settingsFormat,
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: SETTINGS_CATALOGUE }],
      }),
    );
    expect({ planned, written: vi.mocked(settingsFormat.textOf).mock.calls }).toEqual({
      planned: {
        outcome: "ok",
        value: {
          inputs: [carried.input],
          lines: [carried.debtLine],
          files: [PLANNED_SETTINGS, PLANNED_DEBT],
          projected: [carried.plannedProjection],
          projectionEntries: [{ ...carried.plannedProjection, kind: "write" }],
        },
      },
      written: [
        [
          {
            settings: {
              ...LOOPS_SETTINGS,
              checks: [
                {
                  address: { ruleSet: "hone", check: "loop-keyword#loops" },
                  state: { state: "run", engine: "walker" },
                },
              ],
            },
          },
        ],
      ],
    });
  });

  it("carries the declared eslintConfigRoots into the settings it plans, and into the settings the projection is asked over", async () => {
    const paths = everyOk({
      entries: [
        "packages/a",
        SRC_A,
        "hone.eslint.mjs",
        "hone.config.json",
        RECORDS_FOLDER,
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [packagesA, srcA, honeEslintMjs, settingsFile, recordsFolder] = paths.value;

    const carried = createCarriedOver({
      file: srcA,
      projection: honeEslintMjs,
      settingsFile,
      recordsFolder,
    });

    const projectionFilesOf = projecting(carried.projectionPlan);
    const settingsFormat = settingsFormatWriting();
    const planned = await createUpgradePlan(
      createPlanRequest({
        carried,
        projectionFilesOf,
        settingsFormat,
        reading: {
          ...carried.reading,
          selection: { ...SELECTION, eslintConfigRoots: [packagesA] },
        },
      }),
    );
    expect({ planned, written: vi.mocked(settingsFormat.textOf).mock.calls }).toEqual({
      planned: {
        outcome: "ok",
        value: {
          inputs: [carried.input],
          lines: [carried.debtLine],
          files: [PLANNED_SETTINGS, PLANNED_DEBT],
          projected: [carried.plannedProjection],
          projectionEntries: [{ ...carried.plannedProjection, kind: "write" }],
        },
      },
      written: [[{ settings: { ...LOOPS_SETTINGS, eslintConfigRoots: ["packages/a"] } }]],
    });
    expect(projectionFilesOf).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        settings: expect.objectContaining({ eslintConfigRoots: ["packages/a"] }),
      }),
    );
  });

  it("asks for the projection files over the settings and the record documents it planned", async () => {
    const paths = everyOk({
      entries: [SRC_A, "hone.eslint.mjs", "hone.config.json", RECORDS_FOLDER] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [srcA, honeEslintMjs, settingsFile, recordsFolder] = paths.value;

    const carried = createCarriedOver({
      file: srcA,
      projection: honeEslintMjs,
      settingsFile,
      recordsFolder,
    });

    const projectionFilesOf = projecting(carried.projectionPlan);
    await createUpgradePlan(createPlanRequest({ carried, projectionFilesOf }));
    expect(projectionFilesOf).toHaveBeenCalledExactlyOnceWith({
      settings: LOOPS_SETTINGS,
      documents: [
        {
          file: "hone-records/debt/loop-keyword.json",
          version: 2,
          records: [{ answers: "loop-keyword#loops", file: "src/a.ts", note: "legacy loop" }],
        },
      ],
    });
  });

  it("carries a CD-19 authorised location as one record for each package its clause confined, then one for node modules", async () => {
    const paths = everyOk({
      entries: [
        SRC_A,
        "hone.eslint.mjs",
        "src/adapters/ids.ts",
        "hone.config.json",
        RECORDS_FOLDER,
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [srcA, honeEslintMjs, idsTs, settingsFile, recordsFolder] = paths.value;

    const carried = createCarriedOver({
      file: srcA,
      projection: honeEslintMjs,
      settingsFile,
      recordsFolder,
    });
    const idsLocation = { ...IDS_LOCATION_FIELDS, file: idsTs };

    const idsRecord = {
      answers: "outside-import-past-a-boundary#import-or-require",
      file: "src/adapters/ids.ts",
      carried: IDS_ENTRY,
    };
    const projectionFilesOf = projecting({ entries: [], projections: [] });
    await createUpgradePlan(
      createPlanRequest({
        carried,
        projectionFilesOf,
        catalogues: IMPORT_CATALOGUES,
        reading: {
          selection: {
            ...SELECTION,
            clauses: [[IMPORTS_CLAUSE, { state: "run", mechanism: "eslint" }]],
            clauseSettings: [[IMPORTS_CLAUSE, { confinedPackages: ["uuid", "zod"] }]],
          },
          heads: [{ kind: "authorised-location", record: idsLocation, entry: IDS_ENTRY }],
        },
        answered: [
          { kind: "authorised-location", record: idsLocation, answer: { reach: "whole-clause" } },
        ],
      }),
    );
    expect(projectionFilesOf).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        documents: [
          {
            file: "hone-records/authorised-locations/outside-import-past-a-boundary.json",
            version: 2,
            records: [
              { ...idsRecord, outsideParty: "uuid" },
              { ...idsRecord, outsideParty: "zod" },
              { ...idsRecord, outsideParty: "node:" },
            ],
          },
        ],
      }),
    );
  });

  it("refuses to plan when the packages CD-19 confines are not package names", async () => {
    const paths = everyOk({
      entries: [
        SRC_A,
        "hone.eslint.mjs",
        "src/adapters/ids.ts",
        "hone.config.json",
        RECORDS_FOLDER,
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [srcA, honeEslintMjs, idsTs, settingsFile, recordsFolder] = paths.value;

    const carried = createCarriedOver({
      file: srcA,
      projection: honeEslintMjs,
      settingsFile,
      recordsFolder,
    });
    const idsLocation = { ...IDS_LOCATION_FIELDS, file: idsTs };

    const request = createPlanRequest({
      carried,
      projectionFilesOf: projecting({ entries: [], projections: [] }),
      catalogues: IMPORT_CATALOGUES,
      reading: {
        selection: {
          ...SELECTION,
          clauses: [[IMPORTS_CLAUSE, { state: "run", mechanism: "eslint" }]],
          clauseSettings: [[IMPORTS_CLAUSE, { confinedPackages: [""] }]],
        },
        heads: [{ kind: "authorised-location", record: idsLocation, entry: IDS_ENTRY }],
      },
      answered: [
        { kind: "authorised-location", record: idsLocation, answer: { reach: "whole-clause" } },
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
    const paths = everyOk({
      entries: [SRC_A, "hone.eslint.mjs", "hone.config.json", RECORDS_FOLDER] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [srcA, honeEslintMjs, settingsFile, recordsFolder] = paths.value;

    const carried = createCarriedOver({
      file: srcA,
      projection: honeEslintMjs,
      settingsFile,
      recordsFolder,
    });

    const plan = createUpgradePlan(
      createPlanRequest({
        carried,
        projectionFilesOf: projecting({ entries: [], projections: [] }),
      }),
    );

    await expect(plan).resolves.toEqual({
      outcome: "ok",
      value: {
        inputs: [carried.input],
        lines: [carried.debtLine],
        files: [PLANNED_SETTINGS, PLANNED_DEBT],
        projected: [],
        projectionEntries: [],
      },
    });
  });

  it("refuses when the projection could not be made", async () => {
    const paths = everyOk({
      entries: [SRC_A, "hone.eslint.mjs", "hone.config.json", RECORDS_FOLDER] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [srcA, honeEslintMjs, settingsFile, recordsFolder] = paths.value;

    const carried = createCarriedOver({
      file: srcA,
      projection: honeEslintMjs,
      settingsFile,
      recordsFolder,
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

    const plan = createUpgradePlan(createPlanRequest({ carried, projectionFilesOf: failed }));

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
    const paths = everyOk({
      entries: [SRC_A, "hone.eslint.mjs", "hone.config.json", RECORDS_FOLDER] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [srcA, honeEslintMjs, settingsFile, recordsFolder] = paths.value;

    const carried = createCarriedOver({
      file: srcA,
      projection: honeEslintMjs,
      settingsFile,
      recordsFolder,
    });

    const plan = createUpgradePlan(createPlanRequest({ carried, answered: [] }));

    await expect(plan).resolves.toEqual({
      outcome: "failed",
      error: { kind: "carve-out-unanswered", clause: "CD-15#loops", file: "src/a.ts" },
    });
  });

  it("refuses an authorised location the oracle gave no answer for", async () => {
    const paths = everyOk({
      entries: [SRC_A, "hone.eslint.mjs", "hone.config.json", RECORDS_FOLDER] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [srcA, honeEslintMjs, settingsFile, recordsFolder] = paths.value;

    const carried = createCarriedOver({
      file: srcA,
      projection: honeEslintMjs,
      settingsFile,
      recordsFolder,
    });

    const location: Extract<ExceptionRecord, { readonly kind: "authorised-location" }> = {
      kind: "authorised-location",
      clause: LOOPS_CLAUSE,
      mechanism: AUDIT,
      file: srcA,
      reason: "kept",
    };
    const head: HeadRecord = {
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
      createPlanRequest({ carried, reading: { ...carried.reading, heads: [head] }, answered: [] }),
    );

    await expect(plan).resolves.toEqual({
      outcome: "failed",
      error: { kind: "location-unanswered", clause: "CD-15#loops", file: "src/a.ts" },
    });
  });

  it("refuses with the mapping's own refusal when an authorised location is at a check whose symptom no catalogue holds", async () => {
    const paths = everyOk({
      entries: [SRC_A, "hone.eslint.mjs", "hone.config.json", RECORDS_FOLDER] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [srcA, honeEslintMjs, settingsFile, recordsFolder] = paths.value;

    const carried = createCarriedOver({
      file: srcA,
      projection: honeEslintMjs,
      settingsFile,
      recordsFolder,
    });

    const location: Extract<ExceptionRecord, { readonly kind: "authorised-location" }> = {
      kind: "authorised-location",
      clause: LOOPS_CLAUSE,
      mechanism: AUDIT,
      file: srcA,
      reason: "kept",
    };
    const head: HeadRecord = {
      kind: "authorised-location",
      record: location,
      entry: {
        kind: "authorised-location",
        clause: "CD-15#loops",
        file: "src/a.ts",
        reason: "kept",
      },
    };
    const symptomUnheldCatalogues: readonly RuleSetCatalogue[] = [
      {
        ruleSet: TOOL_RULE_SET,
        catalogue: { ...SETTINGS_CATALOGUE, symptoms: [REBINDING], checks: [LOOP_KEYWORD_LOOPS] },
      },
    ];

    const planned = await createUpgradePlan(
      createPlanRequest({
        carried,
        catalogues: symptomUnheldCatalogues,
        reading: { ...carried.reading, heads: [head] },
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
    const paths = everyOk({
      entries: [SRC_A, "hone.eslint.mjs", "hone.config.json", RECORDS_FOLDER] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [file, projection, settingsFile, recordsFolder] = paths.value;

    const carried = createCarriedOver({ file, projection, settingsFile, recordsFolder });

    const location: Extract<ExceptionRecord, { readonly kind: "authorised-location" }> = {
      kind: "authorised-location",
      clause: LOOPS_CLAUSE,
      mechanism: AUDIT,
      file,
      reason: "kept",
    };
    const request = createPlanRequest({
      carried,
      catalogues: [
        {
          ruleSet: TOOL_RULE_SET,
          catalogue: { ...SETTINGS_CATALOGUE, symptoms: [REBINDING], checks: [LOOP_KEYWORD_LOOPS] },
        },
      ],
      reading: {
        selection: {
          ...SELECTION,
          clauses: [
            [LOOPS_CLAUSE, { state: "run", mechanism: AUDIT }],
            [LAYERING_CLAUSE, { state: "run", mechanism: AUDIT }],
          ],
          clauseSettings: [[LAYERING_CLAUSE, { confinedPackages: [""] }]],
        },
        heads: [
          {
            kind: "authorised-location",
            record: location,
            entry: {
              kind: "authorised-location",
              clause: "CD-15#loops",
              file: "src/a.ts",
              reason: "kept",
            },
          },
        ],
      },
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
          { kind: "symptom-unheld", symptom: LOOP_KEYWORD_LOOPS.symptom },
        ],
      },
    });
  });

  it("refuses with both the settings' and the records' own refusals when an authorised location's clause has no check", async () => {
    const paths = everyOk({
      entries: ["src/a.ts", "hone.eslint.mjs", "hone.config.json", RECORDS_FOLDER] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [srcATs, honeEslintMjs, settingsFile, recordsFolder] = paths.value;

    const carried = createCarriedOver({
      file: srcATs,
      projection: honeEslintMjs,
      settingsFile,
      recordsFolder,
    });

    const location = {
      kind: "authorised-location",
      clause: LOOPS_CLAUSE,
      mechanism: AUDIT,
      file: srcATs,
      reason: "the one place",
    } as const;
    const entry = {
      kind: "authorised-location",
      clause: "CD-15#loops",
      file: "src/a.ts",
      reason: "the one place",
    };

    const plan = await createUpgradePlan(
      createPlanRequest({
        carried,
        reading: {
          ...carried.reading,
          heads: [{ kind: "authorised-location", record: location, entry }],
        },
        answered: [
          { kind: "authorised-location", record: location, answer: { reach: "whole-clause" } },
        ],
        catalogues: [],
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
