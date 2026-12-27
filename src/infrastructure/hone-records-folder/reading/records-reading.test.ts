import { assert, describe, expect, it } from "vitest";

import {
  createRuleContent,
  type RuleSetContent,
} from "../../../domain/language-layer/rule-content.ts";
import type {
  Check,
  Symptom,
  AuthorisedLocationKind,
  SymptomCatalogue,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type {
  AuthorisedLocation,
  CatalogueNote,
  RecordsAtBase,
  SymptomReach,
} from "../../../domain/records/hone-records/hone-record.ts";
import { sameRecordIdentity } from "../../../domain/records/hone-records/record-identity.ts";
import type { WhyChain } from "../../../domain/records/why-chain.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { createRecordsReader, readRecords } from "./records-reading.ts";

const NO_ITEMS: RuleSetContent["catalogue"] = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [],
  symptoms: [],
  reviewOnlyChecks: [],
  checks: [],
  namedBans: [],
};

const AUTHORISED_LOCATION_KIND: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const CLAIMED_TYPE: Symptom = {
  ruleSet: "hone",
  name: "claimed-type",
  title: "Claimed type",
  seen: "A cast.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [
    {
      situation: "an outside contract forces the type",
      kind: AUTHORISED_LOCATION_KIND,
      binds: [],
    },
  ],
};

const CAST_CHECK: Check = {
  name: "cast-expressions",
  symptom: { ruleSet: "hone", name: "claimed-type" },
  page: "claimed-type/cast-expressions.md",
  engines: [],
  forms: [],
  findingSpecifics: [],
};

const WHOLE_SYMPTOM: SymptomReach = { reaches: "whole-symptom" };

const TEXT_PAST_ITS_READER: Symptom = {
  ruleSet: "hone",
  name: "text-past-its-reader",
  title: "Text past its reader",
  seen: "A string.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [{ situation: "one test site", kind: AUTHORISED_LOCATION_KIND, binds: [] }],
};

const UNMEASURED: RecordsAtBase = { measured: "no", base: { state: "not-given" } };

const RECORDS_FOLDER = "hone-records";

const SETTINGS_FILE = "hone.config.json";

const DEBT_FILE = "hone-records/debt/claimed-type.json";

const TEXT_DEBT_FILE = "hone-records/debt/text-past-its-reader.json";

const ADAPTER = "src/adapters/ids.ts";

const AUTHORISED_FILE = "hone-records/authorised-locations/claimed-type.json";

const AUTHORISED_TEXT_FILE = "hone-records/authorised-locations/text-past-its-reader.json";

const WHY_CHAIN: WhyChain = {
  whys: [
    {
      why: "Why does held.ts hold this symptom?",
      because: "An outside contract fixes the shape the unit must meet at this place.",
      evidence: "src/held.ts:1.",
    },
    {
      why: "Why does an outside contract fix the shape?",
      because: "The vendor publishes the payload format and validates requests against it.",
      evidence: "https://example.com/spec.",
    },
    {
      why: "Why does the vendor validate requests against the payload format?",
      because: "Its gateway rejects any field outside the published schema before routing.",
      evidence: "https://example.com/gateway.",
    },
    {
      why: "Why does the gateway reject fields outside the published schema?",
      because: "Strict schemas let the vendor version its interface without silent drift.",
      evidence: "https://example.com/versioning.",
    },
    {
      why: "Why do strict schemas let the vendor version without drift?",
      because: "Clients that send unknown fields fail fast, so every client upgrades on purpose.",
      evidence: "https://example.com/upgrades.",
    },
  ],
  rootCause: "Clients that send unknown fields fail fast, so every client upgrades on purpose.",
  rootEvidence: "On 2026-11-20, https://example.com/upgrades still says unknown fields fail fast.",
  readback:
    "Clients that send unknown fields fail fast, therefore the vendor keeps strict schemas, therefore held.ts holds this symptom.",
  owner: "owner decision on example/app#1",
};

const DEBT_PATHS = {
  debtFile: DEBT_FILE,
  recordsFolder: RECORDS_FOLDER,
  settingsFile: SETTINGS_FILE,
};

const AUTHORISED_PATHS = {
  authorisedFile: AUTHORISED_FILE,
  recordsFolder: RECORDS_FOLDER,
  settingsFile: SETTINGS_FILE,
};

describe("readRecords", () => {
  it("places each record by its file and its index there", () => {
    const paths = { ...DEBT_PATHS };
    assert(areRepoPaths(paths));
    const { debtFile, recordsFolder, settingsFile } = paths;
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const records = readRecords({
      settingsFile,
      documents: [
        {
          file: debtFile,
          document: {
            version: 2,
            records: [
              { answers: "claimed-type", file: "src/a.ts" },
              { answers: "claimed-type", file: "src/b.ts" },
            ],
          },
        },
      ],
      symptoms: [CLAIMED_TYPE],
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        records: [
          {
            place: { file: debtFile, index: 0 },
            record: {
              kind: "debt",
              symptom: { ruleSet: "hone", name: "claimed-type" },
              reach: WHOLE_SYMPTOM,
              file: "src/a.ts",
              holding: { held: "stated" },
            },
          },
          {
            place: { file: debtFile, index: 1 },
            record: {
              kind: "debt",
              symptom: { ruleSet: "hone", name: "claimed-type" },
              reach: WHOLE_SYMPTOM,
              file: "src/b.ts",
              holding: { held: "stated" },
            },
          },
        ],
        refused: [],
        notes: [],
        base: { measured: "no", base: { state: "not-given" } },
      },
    });
  });

  it("places the records of the documents in the order the documents come", () => {
    const paths = {
      textDebtFile: TEXT_DEBT_FILE,
      debtFile: DEBT_FILE,
      recordsFolder: RECORDS_FOLDER,
      settingsFile: SETTINGS_FILE,
    };
    assert(areRepoPaths(paths));
    const { textDebtFile, debtFile, recordsFolder, settingsFile } = paths;
    const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE, TEXT_PAST_ITS_READER] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const records = readRecords({
      settingsFile,
      documents: [
        {
          file: textDebtFile,
          document: {
            version: 2,
            records: [{ answers: "text-past-its-reader", file: "src/adapters/system-clock.ts" }],
          },
        },
        {
          file: debtFile,
          document: { version: 2, records: [{ answers: "claimed-type", file: "src/a.ts" }] },
        },
      ],
      symptoms: [CLAIMED_TYPE, TEXT_PAST_ITS_READER],
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        records: [
          {
            place: { file: textDebtFile, index: 0 },
            record: {
              kind: "debt",
              symptom: { ruleSet: "hone", name: "text-past-its-reader" },
              reach: WHOLE_SYMPTOM,
              file: "src/adapters/system-clock.ts",
              holding: { held: "stated" },
            },
          },
          {
            place: { file: debtFile, index: 0 },
            record: {
              kind: "debt",
              symptom: { ruleSet: "hone", name: "claimed-type" },
              reach: WHOLE_SYMPTOM,
              file: "src/a.ts",
              holding: { held: "stated" },
            },
          },
        ],
        refused: [],
        notes: [],
        base: { measured: "no", base: { state: "not-given" } },
      },
    });
  });

  it("places a refused record by its file and index, beside the records it does not stop", () => {
    const paths = { ...DEBT_PATHS };
    assert(areRepoPaths(paths));
    const { debtFile, recordsFolder, settingsFile } = paths;
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const records = readRecords({
      settingsFile,
      documents: [
        {
          file: debtFile,
          document: {
            version: 2,
            records: [{ answers: "claimed-type" }, { answers: "claimed-type", file: "src/b.ts" }],
          },
        },
      ],
      symptoms: [CLAIMED_TYPE],
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        records: [
          {
            place: { file: debtFile, index: 1 },
            record: {
              kind: "debt",
              symptom: { ruleSet: "hone", name: "claimed-type" },
              reach: WHOLE_SYMPTOM,
              file: "src/b.ts",
              holding: { held: "stated" },
            },
          },
        ],
        refused: [
          {
            place: { file: debtFile, index: 0 },
            refusals: [
              {
                kind: "form-refused",
                faults: [{ kind: "field-refused", path: ["file"], refusal: { kind: "missing" } }],
              },
            ],
          },
        ],
        notes: [],
        base: { measured: "no", base: { state: "not-given" } },
      },
    });
  });

  it("carries what a refused authorised location states of its place", () => {
    const paths = everyOk({
      entries: [
        "hone-records/authorised-locations/claimed-type.json",
        "hone-records",
        "hone.config.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [file, recordsFolder, settingsFile] = paths.value;
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const records = readRecords({
      settingsFile,
      documents: [
        {
          file,
          document: { version: 2, records: [{ answers: "claimed-type", file: "src/b.ts" }] },
        },
      ],
      symptoms: [CLAIMED_TYPE],
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
    });
    assert(records.outcome === "ok");

    expect(records.value.refused).toEqual([
      {
        place: { file, index: 0 },
        refusals: [
          {
            kind: "form-refused",
            faults: [
              { kind: "field-refused", path: ["case"], refusal: { kind: "missing" } },
              { kind: "field-refused", path: ["owes"], refusal: { kind: "missing" } },
              { kind: "field-refused", path: ["whyChain"], refusal: { kind: "missing" } },
            ],
          },
        ],
        stated: {
          answers: { reaches: "whole-symptom", symptom: "claimed-type" },
          file: "src/b.ts",
        },
      },
    ]);
  });

  it("refuses a record whose own text names no file it could be filed in, and still reads the records beside it", () => {
    const paths = { ...DEBT_PATHS };
    assert(areRepoPaths(paths));
    const { debtFile, recordsFolder, settingsFile } = paths;
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const records = readRecords({
      settingsFile,
      documents: [
        {
          file: debtFile,
          document: {
            version: 2,
            records: [
              { answers: "/x", file: "src/a.ts" },
              { answers: "claimed-type", file: "src/b.ts" },
            ],
          },
        },
      ],
      symptoms: [CLAIMED_TYPE],
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        records: [
          {
            place: { file: debtFile, index: 1 },
            record: {
              kind: "debt",
              symptom: { ruleSet: "hone", name: "claimed-type" },
              reach: WHOLE_SYMPTOM,
              file: "src/b.ts",
              holding: { held: "stated" },
            },
          },
        ],
        refused: [
          {
            place: { file: debtFile, index: 0 },
            refusals: [
              {
                kind: "form-refused",
                faults: [
                  {
                    kind: "field-refused",
                    path: ["answers"],
                    refusal: { kind: "text-misformed", form: "recorded-reach" },
                  },
                ],
              },
            ],
          },
        ],
        notes: [],
        base: { measured: "no", base: { state: "not-given" } },
      },
    });
  });

  const UNKNOWN_CASE_NOTE: CatalogueNote = {
    kind: "unknown-case",
    case: "needs-it-here",
    owes: "declared-not-asserted",
  };

  const UNKNOWN_CASE_LOCATION = {
    kind: "authorised-location",
    symptom: { ruleSet: "hone", name: "claimed-type" },
    reach: {
      reaches: "one-check",
      check: {
        name: "cast-expressions",
        symptom: { ruleSet: "hone", name: "claimed-type" },
      },
    },
    holding: {
      binding: {},
      held: "stated",
      owing: {
        matches: "not-the-catalogue",
        note: UNKNOWN_CASE_NOTE,
      },
      whyChain: WHY_CHAIN,
    },
  } satisfies Omit<AuthorisedLocation, "file">;

  it("keeps an authorised location whose case is not the catalogue's among the records, and notes it by its place for the report", () => {
    const paths = {
      authorisedFile: AUTHORISED_FILE,
      recordsFolder: RECORDS_FOLDER,
      held: "src/held.ts",
      settingsFile: SETTINGS_FILE,
    };
    assert(areRepoPaths(paths));
    const { authorisedFile, recordsFolder, held, settingsFile } = paths;
    const unknownCaseLocation = { ...UNKNOWN_CASE_LOCATION, file: held };
    const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE], checks: [CAST_CHECK] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });
    const request: Parameters<typeof readRecords>[0] = {
      settingsFile,
      documents: [
        {
          file: authorisedFile,
          document: {
            version: 2,
            records: [
              {
                answers: "claimed-type#cast-expressions",
                file: "src/held.ts",
                case: "needs-it-here",
                owes: "declared-not-asserted",
                whyChain: WHY_CHAIN,
              },
            ],
          },
        },
      ],
      symptoms: [CLAIMED_TYPE],
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
    };

    const reading = readRecords(request);

    expect(reading).toEqual({
      outcome: "ok",
      value: {
        records: [
          {
            place: { file: authorisedFile, index: 0 },
            record: unknownCaseLocation,
          },
        ],
        refused: [],
        notes: [
          {
            place: { file: authorisedFile, index: 0 },
            note: UNKNOWN_CASE_NOTE,
          },
        ],
        base: { measured: "no", base: { state: "not-given" } },
      },
    });
  });

  it("preserves the readable landing records and marks refused evidence incomplete", () => {
    const paths = {
      recordsFolder: RECORDS_FOLDER,
      debtFile: DEBT_FILE,
      brokenFile: "hone-records/debt/broken.json",
      settingsFile: SETTINGS_FILE,
    };
    assert(areRepoPaths(paths));
    const { recordsFolder, debtFile, brokenFile, settingsFile } = paths;
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const records = readRecords({
      settingsFile,
      documents: [],
      symptoms: [CLAIMED_TYPE],
      content,
      recordsFolder,
      namedBans: [],
      base: {
        measured: "yes",
        unmapped: [],
        documents: [
          {
            file: debtFile,
            document: {
              version: 2,
              records: [
                { answers: "claimed-type", file: "src/basket.ts" },
                { answers: "unknown-symptom", file: "src/clock.ts" },
              ],
            },
          },
          { file: brokenFile, document: { records: [] } },
        ],
      },
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        records: [],
        refused: [],
        notes: [],
        base: {
          measured: "partial",
          placements: [
            {
              place: { file: debtFile, index: 0 },
              record: {
                kind: "debt",
                symptom: { ruleSet: "hone", name: "claimed-type" },
                reach: WHOLE_SYMPTOM,
                file: "src/basket.ts",
                holding: { held: "stated" },
              },
            },
          ],
        },
      },
    });
  });

  it("says why the base revision was not measured, as the value it was handed", () => {
    const settingsFile = createRepoPath(SETTINGS_FILE);
    assert(settingsFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const records = readRecords({
      settingsFile: settingsFile.value,
      documents: [],
      symptoms: [CLAIMED_TYPE],
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: {
        measured: "no",
        base: {
          state: "git-failed",
          revision: "origin/main",
          failure: {
            kind: "git-failed",
            command: "git diff",
            fault: { kind: "parser-text", parser: "git", text: "fatal: bad revision" },
          },
        },
      },
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        records: [],
        refused: [],
        notes: [],
        base: {
          measured: "no",
          base: {
            state: "git-failed",
            revision: "origin/main",
            failure: {
              kind: "git-failed",
              command: "git diff",
              fault: { kind: "parser-text", parser: "git", text: "fatal: bad revision" },
            },
          },
        },
      },
    });
  });

  it("refuses a second record of one kind on one symptom and site, naming the first", () => {
    const paths = { ...DEBT_PATHS };
    assert(areRepoPaths(paths));
    const { debtFile, recordsFolder, settingsFile } = paths;
    const record = { answers: "claimed-type", file: "src/a.ts" };
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const records = readRecords({
      settingsFile,
      documents: [{ file: debtFile, document: { version: 2, records: [record, record] } }],
      symptoms: [CLAIMED_TYPE],
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        records: [
          {
            place: { file: debtFile, index: 0 },
            record: {
              kind: "debt",
              symptom: { ruleSet: "hone", name: "claimed-type" },
              reach: WHOLE_SYMPTOM,
              file: "src/a.ts",
              holding: { held: "stated" },
            },
          },
        ],
        refused: [
          {
            place: { file: debtFile, index: 1 },
            refusals: [{ kind: "duplicate", of: { file: debtFile, index: 0 } }],
          },
        ],
        notes: [],
        base: { measured: "no", base: { state: "not-given" } },
      },
    });
  });

  it("reads two records of one kind on two checks of one symptom at one site as two records", () => {
    const paths = { ...DEBT_PATHS };
    assert(areRepoPaths(paths));
    const { debtFile, recordsFolder, settingsFile } = paths;
    const symptom = { ruleSet: "hone", name: "claimed-type" } as const;
    const site = { file: "src/a.ts", holding: { held: "stated" } } as const;
    const nonNullCheck: Check = { ...CAST_CHECK, name: "non-null-assertions" };
    const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE], checks: [CAST_CHECK, nonNullCheck] };

    const records = readRecords({
      settingsFile,
      ...catalogue,
      documents: [
        {
          file: debtFile,
          document: {
            version: 2,
            records: [
              { answers: "claimed-type#cast-expressions", file: "src/a.ts" },
              { answers: "claimed-type#non-null-assertions", file: "src/a.ts" },
            ],
          },
        },
      ],
      content: createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] }),
      recordsFolder,
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        records: [
          {
            place: { file: debtFile, index: 0 },
            record: {
              kind: "debt",
              symptom,
              reach: { reaches: "one-check", check: { name: "cast-expressions", symptom } },
              ...site,
            },
          },
          {
            place: { file: debtFile, index: 1 },
            record: {
              kind: "debt",
              symptom,
              reach: { reaches: "one-check", check: { name: "non-null-assertions", symptom } },
              ...site,
            },
          },
        ],
        refused: [],
        notes: [],
        base: { measured: "no", base: { state: "not-given" } },
      },
    });
  });

  it("reads a record on a whole symptom and one on a check of it, at one site, as two records", () => {
    const paths = { ...DEBT_PATHS };
    assert(areRepoPaths(paths));
    const { debtFile, recordsFolder, settingsFile } = paths;
    const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE], checks: [CAST_CHECK] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const records = readRecords({
      settingsFile,
      documents: [
        {
          file: debtFile,
          document: {
            version: 2,
            records: [
              { answers: "claimed-type", file: "src/a.ts" },
              { answers: "claimed-type#cast-expressions", file: "src/a.ts" },
            ],
          },
        },
      ],
      symptoms: [CLAIMED_TYPE],
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        records: [
          {
            place: { file: debtFile, index: 0 },
            record: {
              kind: "debt",
              symptom: { ruleSet: "hone", name: "claimed-type" },
              reach: WHOLE_SYMPTOM,
              file: "src/a.ts",
              holding: { held: "stated" },
            },
          },
          {
            place: { file: debtFile, index: 1 },
            record: {
              kind: "debt",
              symptom: { ruleSet: "hone", name: "claimed-type" },
              reach: {
                reaches: "one-check",
                check: {
                  name: "cast-expressions",
                  symptom: { ruleSet: "hone", name: "claimed-type" },
                },
              },
              file: "src/a.ts",
              holding: { held: "stated" },
            },
          },
        ],
        refused: [],
        notes: [],
        base: { measured: "no", base: { state: "not-given" } },
      },
    });
  });

  it("keeps an authorised location naming a check its symptom does not have among the records, and notes the check by its place for the report", () => {
    const paths = { ...AUTHORISED_PATHS };
    assert(areRepoPaths(paths));
    const { authorisedFile, recordsFolder, settingsFile } = paths;
    const entry = {
      answers: "claimed-type#no-such-check",
      file: "src/held.ts",
      carried: { kind: "authorised-location" },
    };
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const records = readRecords({
      settingsFile,
      documents: [{ file: authorisedFile, document: { version: 2, records: [entry] } }],
      symptoms: [CLAIMED_TYPE],
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        records: [
          {
            place: { file: authorisedFile, index: 0 },
            record: {
              kind: "authorised-location",
              symptom: { ruleSet: "hone", name: "claimed-type" },
              reach: { reaches: "unknown-check", check: "no-such-check" },
              file: "src/held.ts",
              holding: {
                binding: {},
                held: "carried",
                entry: { kind: "authorised-location" },
                lacks: ["case", "owes", "whyChain"],
                standing: { judgement: "unjudged", cause: "base-not-measured" },
              },
            },
          },
        ],
        refused: [],
        notes: [
          {
            place: { file: authorisedFile, index: 0 },
            note: {
              kind: "unknown-check",
              symptom: { ruleSet: "hone", name: "claimed-type" },
              check: "no-such-check",
            },
          },
        ],
        base: { measured: "no", base: { state: "not-given" } },
      },
    });
  });

  it("notes both the check and the case of an authorised location that names neither as the catalogue does", () => {
    const paths = { ...AUTHORISED_PATHS };
    assert(areRepoPaths(paths));
    const { authorisedFile, recordsFolder, settingsFile } = paths;
    const symptom = { ruleSet: "hone", name: "claimed-type" } as const;
    const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] };
    const entry = {
      answers: "claimed-type#no-such-check",
      file: "src/held.ts",
      case: "needs-it-here",
      owes: "declared-not-asserted",
      whyChain: WHY_CHAIN,
    };

    const records = readRecords({
      settingsFile,
      ...catalogue,
      documents: [{ file: authorisedFile, document: { version: 2, records: [entry] } }],
      content: createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] }),
      recordsFolder,
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        records: [
          {
            place: { file: authorisedFile, index: 0 },
            record: {
              kind: "authorised-location",
              symptom,
              reach: { reaches: "unknown-check", check: "no-such-check" },
              file: "src/held.ts",
              holding: {
                binding: {},
                held: "stated",
                owing: {
                  matches: "not-the-catalogue",
                  note: {
                    kind: "unknown-case",
                    case: "needs-it-here",
                    owes: "declared-not-asserted",
                  },
                },
                whyChain: WHY_CHAIN,
              },
            },
          },
        ],
        refused: [],
        notes: [
          {
            place: { file: authorisedFile, index: 0 },
            note: { kind: "unknown-check", symptom, check: "no-such-check" },
          },
          {
            place: { file: authorisedFile, index: 0 },
            note: { kind: "unknown-case", case: "needs-it-here", owes: "declared-not-asserted" },
          },
        ],
        base: { measured: "no", base: { state: "not-given" } },
      },
    });
  });

  it("refuses a second record of one kind on one check and site, naming the first", () => {
    const paths = { ...DEBT_PATHS };
    assert(areRepoPaths(paths));
    const { debtFile, recordsFolder, settingsFile } = paths;
    const record = { answers: "claimed-type#cast-expressions", file: "src/a.ts" };
    const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE], checks: [CAST_CHECK] };
    const claimedType = { ruleSet: "hone", name: "claimed-type" };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const records = readRecords({
      settingsFile,
      documents: [{ file: debtFile, document: { version: 2, records: [record, record] } }],
      symptoms: [CLAIMED_TYPE],
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        records: [
          {
            place: { file: debtFile, index: 0 },
            record: {
              kind: "debt",
              symptom: claimedType,
              reach: {
                reaches: "one-check",
                check: { name: "cast-expressions", symptom: claimedType },
              },
              file: "src/a.ts",
              holding: { held: "stated" },
            },
          },
        ],
        refused: [
          {
            place: { file: debtFile, index: 1 },
            refusals: [{ kind: "duplicate", of: { file: debtFile, index: 0 } }],
          },
        ],
        notes: [],
        base: { measured: "no", base: { state: "not-given" } },
      },
    });
  });

  it("holds two records the same only when each field of their identity is the same, never by joined text", () => {
    const files = { spaced: "src/a b", plain: "src/a" };
    assert(areRepoPaths(files));
    const { spaced, plain } = files;

    const identity = sameRecordIdentity({
      left: {
        kind: "authorised-location",
        symptom: { ruleSet: "hone", name: "claimed-type" },
        reach: { reaches: "one-check", check: CAST_CHECK },
        file: spaced,
        holding: {
          binding: { "outside-party": { kind: "package", dependency: "c" } },
          held: "carried",
          entry: {},
          lacks: [],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
      right: {
        kind: "authorised-location",
        symptom: { ruleSet: "hone", name: "claimed-type" },
        reach: { reaches: "one-check", check: CAST_CHECK },
        file: plain,
        holding: {
          binding: { "outside-party": { kind: "package", dependency: "b c" } },
          held: "carried",
          entry: {},
          lacks: [],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
    });

    expect(identity).toBe("different");
  });

  it("holds a package and a module different even where their text could meet", () => {
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");

    const identity = sameRecordIdentity({
      left: {
        kind: "authorised-location",
        symptom: { ruleSet: "hone", name: "claimed-type" },
        reach: { reaches: "one-check", check: CAST_CHECK },
        file: adapter.value,
        holding: {
          binding: { "outside-party": { kind: "package", dependency: "node:fs" } },
          held: "carried",
          entry: {},
          lacks: [],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
      right: {
        kind: "authorised-location",
        symptom: { ruleSet: "hone", name: "claimed-type" },
        reach: { reaches: "one-check", check: CAST_CHECK },
        file: adapter.value,
        holding: {
          binding: { "outside-party": { kind: "scheme-module", specifier: "node:fs" } },
          held: "carried",
          entry: {},
          lacks: [],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
    });

    expect(identity).toBe("different");
  });

  const OUTSIDE_IMPORT_SYMPTOM: Symptom = {
    ruleSet: "hone",
    name: "outside-import-past-a-boundary",
    title: "Outside import past a boundary",
    seen: "A package imported outside its adapter.",
    mayIndicate: [],
    breachUsuallySits: "in the importing file",
    recipes: [],
    correctUses: [
      {
        situation: "the adapter for that outside party",
        kind: AUTHORISED_LOCATION_KIND,
        binds: ["outside-party"],
      },
    ],
  };
  const OUTSIDE_IMPORT_CHECK: Check = {
    name: "import-or-require",
    symptom: { ruleSet: "hone", name: "outside-import-past-a-boundary" },
    page: "outside-import-past-a-boundary/import-or-require.md",
    engines: [],
    forms: [],
    findingSpecifics: ["outside-party"],
  };
  const OUTSIDE_IMPORT_RECORDS_FILE =
    "hone-records/authorised-locations/outside-import-past-a-boundary.json";
  const UUID_LOCATION = {
    kind: "authorised-location",
    symptom: { ruleSet: "hone", name: "outside-import-past-a-boundary" },
    reach: {
      reaches: "one-check",
      check: {
        name: "import-or-require",
        symptom: { ruleSet: "hone", name: "outside-import-past-a-boundary" },
      },
    },
    holding: {
      held: "carried",
      binding: { "outside-party": { kind: "package", dependency: "uuid" } },
      entry: { kind: "authorised-location" },
      lacks: ["case", "owes", "whyChain"],
      standing: { judgement: "unjudged", cause: "base-not-measured" },
    },
  } satisfies Omit<AuthorisedLocation, "file">;

  const CARRIED_IMPORT_LOCATION = {
    answers: "outside-import-past-a-boundary#import-or-require",
    file: "src/adapters/ids.ts",
    carried: { kind: "authorised-location" },
  };

  it("reads two authorised locations that differ only by their outside party as two records", () => {
    const paths = {
      outsideImportRecordsFile: OUTSIDE_IMPORT_RECORDS_FILE,
      recordsFolder: RECORDS_FOLDER,
      adapter: ADAPTER,
      settingsFile: SETTINGS_FILE,
    };
    assert(areRepoPaths(paths));
    const { outsideImportRecordsFile, recordsFolder, adapter, settingsFile } = paths;
    const uuidLocation = { ...UUID_LOCATION, file: adapter };
    const catalogue = {
      ...NO_ITEMS,
      symptoms: [OUTSIDE_IMPORT_SYMPTOM],
      checks: [OUTSIDE_IMPORT_CHECK],
    };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });
    const request: Parameters<typeof readRecords>[0] = {
      settingsFile,
      documents: [
        {
          file: outsideImportRecordsFile,
          document: {
            version: 2,
            records: [
              { ...CARRIED_IMPORT_LOCATION, outsideParty: "uuid" },
              { ...CARRIED_IMPORT_LOCATION, outsideParty: "node:" },
            ],
          },
        },
      ],
      symptoms: [OUTSIDE_IMPORT_SYMPTOM],
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
    };

    const reading = readRecords(request);

    expect(reading).toEqual({
      outcome: "ok",
      value: {
        base: UNMEASURED,
        notes: [],
        records: [
          { place: { file: outsideImportRecordsFile, index: 0 }, record: uuidLocation },
          {
            place: { file: outsideImportRecordsFile, index: 1 },
            record: {
              ...uuidLocation,
              holding: {
                ...uuidLocation.holding,
                binding: { "outside-party": { kind: "scheme", scheme: "node:" } },
              },
            },
          },
        ],
        refused: [],
      },
    });
  });

  it("refuses a second authorised location for one check, file and outside party, naming the first", () => {
    const paths = {
      outsideImportRecordsFile: OUTSIDE_IMPORT_RECORDS_FILE,
      recordsFolder: RECORDS_FOLDER,
      adapter: ADAPTER,
      settingsFile: SETTINGS_FILE,
    };
    assert(areRepoPaths(paths));
    const { outsideImportRecordsFile, recordsFolder, adapter, settingsFile } = paths;
    const uuidLocation = { ...UUID_LOCATION, file: adapter };
    const carriedUuid = { ...CARRIED_IMPORT_LOCATION, outsideParty: "uuid" };
    const catalogue = {
      ...NO_ITEMS,
      symptoms: [OUTSIDE_IMPORT_SYMPTOM],
      checks: [OUTSIDE_IMPORT_CHECK],
    };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });
    const request: Parameters<typeof readRecords>[0] = {
      settingsFile,
      documents: [
        {
          file: outsideImportRecordsFile,
          document: { version: 2, records: [carriedUuid, carriedUuid] },
        },
      ],
      symptoms: [OUTSIDE_IMPORT_SYMPTOM],
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
    };

    const reading = readRecords(request);

    expect(reading).toEqual({
      outcome: "ok",
      value: {
        base: UNMEASURED,
        notes: [],
        records: [{ place: { file: outsideImportRecordsFile, index: 0 }, record: uuidLocation }],
        refused: [
          {
            place: { file: outsideImportRecordsFile, index: 1 },
            refusals: [{ kind: "duplicate", of: { file: outsideImportRecordsFile, index: 0 } }],
          },
        ],
      },
    });
  });

  it.each([
    {
      symptom: { ruleSet: "hone", name: "claimed-type" },
      filePath: DEBT_FILE,
    },
    {
      symptom: { ruleSet: "hone", name: "text-past-its-reader" },
      filePath: TEXT_DEBT_FILE,
    },
  ] as const)(
    "accepts debt on $symptom.name: debt is debt, not blockers",
    ({ symptom, filePath }) => {
      const paths = { file: filePath, recordsFolder: RECORDS_FOLDER, settingsFile: SETTINGS_FILE };
      assert(areRepoPaths(paths));
      const { file, recordsFolder, settingsFile } = paths;
      const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE, TEXT_PAST_ITS_READER] };
      const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

      const records = readRecords({
        settingsFile,
        documents: [
          {
            file,
            document: { version: 2, records: [{ answers: symptom.name, file: "src/held.ts" }] },
          },
        ],
        symptoms: [CLAIMED_TYPE, TEXT_PAST_ITS_READER],
        content,
        recordsFolder,
        namedBans: [],
        base: UNMEASURED,
      });

      expect(records).toEqual({
        outcome: "ok",
        value: {
          records: [
            {
              place: { file, index: 0 },
              record: {
                kind: "debt",
                symptom,
                reach: WHOLE_SYMPTOM,
                file: "src/held.ts",
                holding: { held: "stated" },
              },
            },
          ],
          refused: [],
          notes: [],
          base: { measured: "no", base: { state: "not-given" } },
        },
      });
    },
  );

  it.each([
    {
      symptom: CLAIMED_TYPE,
      answers: "claimed-type#cast-expressions",
      filePath: AUTHORISED_FILE,
      records: [
        {
          place: { file: AUTHORISED_FILE, index: 0 },
          record: {
            kind: "authorised-location",
            symptom: { ruleSet: "hone", name: "claimed-type" },
            reach: {
              reaches: "one-check",
              check: {
                name: "cast-expressions",
                symptom: { ruleSet: "hone", name: "claimed-type" },
              },
            },
            file: "src/held.ts",
            holding: {
              binding: {},
              held: "stated",
              owing: {
                matches: "not-the-catalogue",
                note: {
                  kind: "unknown-case",
                  case: "gives-a-value-its-type",
                  owes: "declared-not-asserted",
                },
              },
              whyChain: WHY_CHAIN,
            },
          },
        },
      ],
      notes: [
        {
          place: { file: AUTHORISED_FILE, index: 0 },
          note: {
            kind: "unknown-case",
            case: "gives-a-value-its-type",
            owes: "declared-not-asserted",
          },
        },
      ],
    },
    {
      symptom: TEXT_PAST_ITS_READER,
      answers: "text-past-its-reader#json-parse",
      filePath: AUTHORISED_TEXT_FILE,
      records: [
        {
          place: { file: AUTHORISED_TEXT_FILE, index: 0 },
          record: {
            kind: "authorised-location",
            symptom: { ruleSet: "hone", name: "text-past-its-reader" },
            reach: { reaches: "unknown-check", check: "json-parse" },
            file: "src/held.ts",
            holding: {
              binding: {},
              held: "stated",
              owing: {
                matches: "not-the-catalogue",
                note: {
                  kind: "unknown-case",
                  case: "gives-a-value-its-type",
                  owes: "declared-not-asserted",
                },
              },
              whyChain: WHY_CHAIN,
            },
          },
        },
      ],
      notes: [
        {
          place: { file: AUTHORISED_TEXT_FILE, index: 0 },
          note: {
            kind: "unknown-check",
            symptom: { ruleSet: "hone", name: "text-past-its-reader" },
            check: "json-parse",
          },
        },
        {
          place: { file: AUTHORISED_TEXT_FILE, index: 0 },
          note: {
            kind: "unknown-case",
            case: "gives-a-value-its-type",
            owes: "declared-not-asserted",
          },
        },
      ],
    },
  ] as const)(
    "never refuses an authorised location for being on $symptom.name",
    ({ answers, filePath, records: expectedRecords, notes }) => {
      const paths = { file: filePath, recordsFolder: RECORDS_FOLDER, settingsFile: SETTINGS_FILE };
      assert(areRepoPaths(paths));
      const { file, recordsFolder, settingsFile } = paths;
      const symptoms = [CLAIMED_TYPE, TEXT_PAST_ITS_READER];
      const catalogue = { ...NO_ITEMS, symptoms, checks: [CAST_CHECK] };

      const reading = readRecords({
        settingsFile,
        documents: [
          {
            file,
            document: {
              version: 2,
              records: [
                {
                  answers,
                  file: "src/held.ts",
                  case: "gives-a-value-its-type",
                  owes: "declared-not-asserted",
                  whyChain: WHY_CHAIN,
                },
              ],
            },
          },
        ],
        symptoms,
        content: createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] }),
        recordsFolder,
        namedBans: [],
        base: UNMEASURED,
      });

      expect(reading).toEqual({
        outcome: "ok",
        value: {
          records: expectedRecords,
          refused: [],
          notes,
          base: { measured: "no", base: { state: "not-given" } },
        },
      });
    },
  );

  it("refuses a document that is not version 2, with the form's faults as values", () => {
    const paths = { ...DEBT_PATHS };
    assert(areRepoPaths(paths));
    const { debtFile, recordsFolder, settingsFile } = paths;
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS } }],
    });

    const records = readRecords({
      settingsFile,
      documents: [{ file: debtFile, document: { version: 1, records: [] } }],
      symptoms: [],
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "document-refused",
          file: debtFile,
          fields: [
            {
              kind: "field-refused",
              path: ["version"],
              refusal: { kind: "value-not-allowed", allowed: [2] },
            },
          ],
        },
      ],
    });
  });

  it("refuses a file that is not a records file", () => {
    const paths = {
      recordsFolder: RECORDS_FOLDER,
      file: "hone-records/carve-outs/claimed-type.json",
      settingsFile: SETTINGS_FILE,
    };
    assert(areRepoPaths(paths));
    const { recordsFolder, file, settingsFile } = paths;
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS } }],
    });

    const records = readRecords({
      settingsFile,
      documents: [{ file, document: { version: 2, records: [] } }],
      symptoms: [],
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "failed",
      error: [{ kind: "not-a-records-file", file }],
    });
  });

  it("reads a team's debt in its rule set's folder as owed on the team's symptom", () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const paths = {
      adapter: ADAPTER,
      recordsFolder: RECORDS_FOLDER,
      file: "hone-records/acme/debt/claimed-type.json",
      settingsFile: SETTINGS_FILE,
    };
    assert(areRepoPaths(paths));
    const { adapter, recordsFolder, file, settingsFile } = paths;
    const acme = { name: acmeRuleSet.value };
    const teamClaimedType: Symptom = { ...CLAIMED_TYPE, ruleSet: acme };
    const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE, teamClaimedType] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const records = readRecords({
      settingsFile,
      documents: [
        {
          file,
          document: { version: 2, records: [{ answers: "claimed-type", file: adapter }] },
        },
      ],
      symptoms: [CLAIMED_TYPE, teamClaimedType],
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        records: [
          {
            place: { file, index: 0 },
            record: {
              kind: "debt",
              symptom: { ruleSet: acme, name: "claimed-type" },
              reach: WHOLE_SYMPTOM,
              file: adapter,
              holding: { held: "stated" },
            },
          },
        ],
        refused: [],
        notes: [],
        base: { measured: "no", base: { state: "not-given" } },
      },
    });
  });

  it("establishes carried debt that the same file at the measured base holds word for word", () => {
    const paths = {
      recordsFolder: RECORDS_FOLDER,
      file: "hone-records/debt/claimed-type.json",
      settingsFile: SETTINGS_FILE,
    };
    assert(areRepoPaths(paths));
    const { recordsFolder, file, settingsFile } = paths;
    const carried = { kind: "file-carve-out", clause: "CD-2#cast-expressions", file: ADAPTER };
    const document = {
      version: 2,
      records: [{ answers: "claimed-type", file: ADAPTER, carried }],
    };
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const reading = readRecords({
      settingsFile,
      documents: [{ file, document }],
      symptoms: [CLAIMED_TYPE],
      content,
      recordsFolder,
      namedBans: [],
      base: { measured: "yes", documents: [{ file, document }], unmapped: [] },
    });

    assert(reading.outcome === "ok");
    expect({ records: reading.value.records, refused: reading.value.refused }).toEqual({
      records: [
        {
          place: { file, index: 0 },
          record: {
            kind: "debt",
            symptom: { ruleSet: "hone", name: "claimed-type" },
            reach: WHOLE_SYMPTOM,
            file: ADAPTER,
            holding: {
              held: "carried",
              entry: carried,
              lacks: [],
              standing: { judgement: "established" },
            },
          },
        },
      ],
      refused: [],
    });
  });

  it("refuses carried debt changed since the measured base, keeping the record as written so it still holds its symptom and file", () => {
    const paths = {
      recordsFolder: RECORDS_FOLDER,
      file: "hone-records/debt/claimed-type.json",
      settingsFile: SETTINGS_FILE,
    };
    assert(areRepoPaths(paths));
    const { recordsFolder, file, settingsFile } = paths;
    const carried = { kind: "file-carve-out", clause: "CD-2#cast-expressions", file: ADAPTER };
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const reading = readRecords({
      settingsFile,
      documents: [
        {
          file,
          document: { version: 2, records: [{ answers: "claimed-type", file: ADAPTER, carried }] },
        },
      ],
      symptoms: [CLAIMED_TYPE],
      content,
      recordsFolder,
      namedBans: [],
      base: {
        measured: "yes",
        documents: [{ file, document: { version: 2, records: [] } }],
        unmapped: [],
      },
    });

    assert(reading.outcome === "ok");
    expect({ records: reading.value.records, refused: reading.value.refused }).toEqual({
      records: [],
      refused: [
        {
          place: { file, index: 0 },
          refusals: [{ kind: "carried-changed-since-base" }],
          written: {
            kind: "debt",
            symptom: { ruleSet: "hone", name: "claimed-type" },
            reach: WHOLE_SYMPTOM,
            file: ADAPTER,
            holding: {
              held: "carried",
              entry: carried,
              lacks: [],
              standing: { judgement: "unjudged", cause: "base-not-measured" },
            },
          },
        },
      ],
    });
  });

  it("refuses a records file in the folder of a rule set the catalogue holds no symptom of, naming the rule set and the settings file the run read", () => {
    const paths = {
      recordsFolder: RECORDS_FOLDER,
      file: "hone-records/acme/debt/claimed-type.json",
      settingsFile: "config/hone.config.json",
    };
    assert(areRepoPaths(paths));
    const { recordsFolder, file, settingsFile } = paths;
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const records = readRecords({
      settingsFile,
      documents: [{ file, document: { version: 2, records: [] } }],
      symptoms: [CLAIMED_TYPE],
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "failed",
      error: [{ kind: "unknown-rule-set", file, ruleSet: "acme", settingsFile }],
    });
  });

  it("reads Hone's own records file though the catalogue holds no symptom of Hone's", () => {
    const paths = {
      recordsFolder: RECORDS_FOLDER,
      file: "hone-records/debt/claimed-type.json",
      settingsFile: SETTINGS_FILE,
    };
    assert(areRepoPaths(paths));
    const { recordsFolder, file, settingsFile } = paths;
    const content = createRuleContent({ catalogues: [] });

    const records = readRecords({
      settingsFile,
      documents: [{ file, document: { version: 2, records: [] } }],
      symptoms: [],
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        records: [],
        refused: [],
        notes: [],
        base: { measured: "no", base: { state: "not-given" } },
      },
    });
  });
});

describe("createRecordsReader", () => {
  const HANDED_FOLDER = "config/records";

  const CLAIMED_TYPE_CATALOGUE: SymptomCatalogue = {
    principles: [],
    rules: [],
    cases: [],
    recipes: [],
    recordKinds: [AUTHORISED_LOCATION_KIND],
    symptoms: [CLAIMED_TYPE],
    reviewOnlyChecks: [],
    checks: [],
    namedBans: [],
  };

  const CLAIMED_TYPE_CONTENT = createRuleContent({
    catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: CLAIMED_TYPE_CATALOGUE }],
  });

  const CLAIMED_TYPE_DOCUMENT = {
    version: 2,
    records: [{ answers: "claimed-type", file: "src/a.ts" }],
  };

  it("reads records under the records folder it is handed", () => {
    const paths = {
      recordsFolder: HANDED_FOLDER,
      file: "config/records/debt/claimed-type.json",
      settingsFile: SETTINGS_FILE,
    };
    assert(areRepoPaths(paths));
    const { recordsFolder, file, settingsFile } = paths;

    const reading = createRecordsReader({ recordsFolder, settingsFile }).recordsReadingOf({
      documents: [{ file, document: CLAIMED_TYPE_DOCUMENT }],
      content: CLAIMED_TYPE_CONTENT,
      base: UNMEASURED,
    });

    expect(reading).toEqual({
      outcome: "ok",
      value: {
        records: [
          {
            place: { file, index: 0 },
            record: {
              kind: "debt",
              symptom: { ruleSet: "hone", name: "claimed-type" },
              reach: WHOLE_SYMPTOM,
              file: "src/a.ts",
              holding: { held: "stated" },
            },
          },
        ],
        refused: [],
        notes: [],
        base: UNMEASURED,
      },
    });
  });

  it("places the base's records under the records folder it is handed", () => {
    const paths = {
      recordsFolder: HANDED_FOLDER,
      file: "config/records/debt/claimed-type.json",
      settingsFile: SETTINGS_FILE,
    };
    assert(areRepoPaths(paths));
    const { recordsFolder, file, settingsFile } = paths;
    const documents = [{ file, document: CLAIMED_TYPE_DOCUMENT }];

    const reading = createRecordsReader({ recordsFolder, settingsFile }).recordsReadingOf({
      documents: [],
      content: CLAIMED_TYPE_CONTENT,
      base: { measured: "yes", documents, unmapped: [] },
    });

    expect(reading).toEqual({
      outcome: "ok",
      value: {
        records: [],
        refused: [],
        notes: [],
        base: {
          measured: "yes",
          placements: [
            {
              place: { file, index: 0 },
              record: {
                kind: "debt",
                symptom: { ruleSet: "hone", name: "claimed-type" },
                reach: WHOLE_SYMPTOM,
                file: "src/a.ts",
                holding: { held: "stated" },
              },
            },
          ],
        },
      },
    });
  });

  it("refuses a records file outside the records folder it is handed", () => {
    const paths = {
      recordsFolder: HANDED_FOLDER,
      file: "hone-records/debt/claimed-type.json",
      settingsFile: SETTINGS_FILE,
    };
    assert(areRepoPaths(paths));
    const { recordsFolder, file, settingsFile } = paths;

    const reading = createRecordsReader({ recordsFolder, settingsFile }).recordsReadingOf({
      documents: [{ file, document: CLAIMED_TYPE_DOCUMENT }],
      content: CLAIMED_TYPE_CONTENT,
      base: UNMEASURED,
    });

    expect(reading).toEqual({ outcome: "failed", error: [{ kind: "not-a-records-file", file }] });
  });

  it("names the settings file it is handed when a records file sits under an undeclared rule set", () => {
    const paths = {
      recordsFolder: HANDED_FOLDER,
      file: "config/records/acme/debt/claimed-type.json",
      settingsFile: "config/hone.config.json",
    };
    assert(areRepoPaths(paths));
    const { recordsFolder, file, settingsFile } = paths;

    const reading = createRecordsReader({ recordsFolder, settingsFile }).recordsReadingOf({
      documents: [{ file, document: { version: 2, records: [] } }],
      content: CLAIMED_TYPE_CONTENT,
      base: UNMEASURED,
    });

    expect(reading).toEqual({
      outcome: "failed",
      error: [{ kind: "unknown-rule-set", file, ruleSet: "acme", settingsFile }],
    });
  });
});

it("keeps readable landing records and marks incomplete evidence when a landing row is refused", () => {
  const paths = { ...DEBT_PATHS };
  assert(areRepoPaths(paths));
  const { debtFile, recordsFolder, settingsFile } = paths;
  const good = { answers: "claimed-type#cast-expressions", file: "src/cart.ts", findings: 2 };
  const bad = { answers: "claimed-type#cast-expressions", file: "src/order.ts", findings: -1 };
  const documents = [{ file: debtFile, document: { version: 2, records: [good, bad] } }];
  const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE], checks: [CAST_CHECK] };
  const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

  const read = readRecords({
    settingsFile,
    documents: [],
    base: { measured: "yes", documents, unmapped: [] },
    symptoms: [CLAIMED_TYPE],
    content,
    recordsFolder,
    namedBans: [],
  });

  expect(read).toEqual({
    outcome: "ok",
    value: {
      records: [],
      refused: [],
      notes: [],
      base: {
        measured: "partial",
        placements: [
          {
            place: { file: debtFile, index: 0 },
            record: {
              kind: "debt",
              symptom: { ruleSet: "hone", name: "claimed-type" },
              reach: {
                reaches: "one-check",
                check: {
                  name: "cast-expressions",
                  symptom: { ruleSet: "hone", name: "claimed-type" },
                },
              },
              file: "src/cart.ts",
              findings: 2,
              holding: { held: "stated" },
            },
          },
        ],
      },
    },
  });
});
