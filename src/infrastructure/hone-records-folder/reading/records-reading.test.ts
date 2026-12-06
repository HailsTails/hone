import { assert, describe, expect, it } from "vitest";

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
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { clauseIdOf } from "../../../domain/rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../../domain/rule-set/discipline-id-of.ts";
import { ruleSetNameOf } from "../../../domain/rule-set/rule-set-name-of.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { createRecordsReader, readRecords } from "./records-reading.ts";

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

const CLAIMED_TYPE_ADDRESS = { ruleSet: "hone", name: "claimed-type" } as const;

const CAST_CHECK: Check = {
  name: "cast-expressions",
  symptom: { ruleSet: "hone", name: "claimed-type" },
  page: "claimed-type/cast-expressions.md",
  clause: {
    ruleSet: TOOL_RULE_SET,
    discipline: disciplineIdOf("CD-2"),
    clause: clauseIdOf("cast-expressions"),
  },
  engines: [],
  forms: [],
  findingSpecifics: [],
};

const NON_NULL_CHECK: Check = {
  name: "non-null-assertions",
  symptom: { ruleSet: "hone", name: "claimed-type" },
  page: "claimed-type/non-null-assertions.md",
  clause: {
    ruleSet: TOOL_RULE_SET,
    discipline: disciplineIdOf("CD-2"),
    clause: clauseIdOf("non-null-assertions"),
  },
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

const DEBT_FILE = "hone-records/debt/claimed-type.json";

const ADAPTER = "src/adapters/ids.ts";

const AUTHORISED_FILE = "hone-records/authorised-locations/claimed-type.json";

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

const TEXT_PAST_ITS_READER_JSON = "hone-records/debt/text-past-its-reader.json";

const BROKEN_JSON = "hone-records/debt/broken.json";

const A_B = "src/a b";

const A = "src/a";

const CLAIMED_TYPE_JSON = "hone-records/acme/debt/claimed-type.json";

const STATED_DEBT = { kind: "debt", reach: WHOLE_SYMPTOM, holding: { held: "stated" } } as const;

describe("readRecords", () => {
  it("places each record by its file and its index there, in the order the documents come", () => {
    const paths = everyOk({
      entries: [RECORDS_FOLDER, TEXT_PAST_ITS_READER_JSON, DEBT_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, textDebtFile, debtFile] = paths.value;

    const records = readRecords({
      recordsFolder,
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
          document: {
            version: 2,
            records: [
              { answers: "claimed-type", file: "src/a.ts" },
              { answers: "claimed-type", file: "src/b.ts" },
            ],
          },
        },
      ],
      symptoms: [CLAIMED_TYPE, TEXT_PAST_ITS_READER],
      checks: [],
      recipes: [],
      cases: [],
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
              ...STATED_DEBT,
              symptom: { ruleSet: "hone", name: "text-past-its-reader" },
              file: "src/adapters/system-clock.ts",
            },
          },
          {
            place: { file: debtFile, index: 0 },
            record: {
              ...STATED_DEBT,
              symptom: { ruleSet: "hone", name: "claimed-type" },
              file: "src/a.ts",
            },
          },
          {
            place: { file: debtFile, index: 1 },
            record: {
              ...STATED_DEBT,
              symptom: { ruleSet: "hone", name: "claimed-type" },
              file: "src/b.ts",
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
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const records = readRecords({
      recordsFolder: recordsFolder.value,
      documents: [
        {
          file: debtFile.value,
          document: {
            version: 2,
            records: [{ answers: "claimed-type" }, { answers: "claimed-type", file: "src/b.ts" }],
          },
        },
      ],
      symptoms: [CLAIMED_TYPE],
      checks: [],
      recipes: [],
      cases: [],
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        records: [
          {
            place: { file: debtFile.value, index: 1 },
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
            place: { file: debtFile.value, index: 0 },
            refusals: [
              { kind: "form-refused", issues: [expect.objectContaining({ path: ["file"] })] },
            ],
          },
        ],
        notes: [],
        base: { measured: "no", base: { state: "not-given" } },
      },
    });
  });

  it("refuses a record whose own text names no file it could be filed in, and still reads the records beside it", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const records = readRecords({
      recordsFolder: recordsFolder.value,
      documents: [
        {
          file: debtFile.value,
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
      checks: [],
      recipes: [],
      cases: [],
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        records: [
          {
            place: { file: debtFile.value, index: 1 },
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
            place: { file: debtFile.value, index: 0 },
            refusals: [
              { kind: "form-refused", issues: [expect.objectContaining({ path: ["answers"] })] },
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

  const HELD_LOCATION_FILE = "src/held.ts";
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
    const paths = everyOk({
      entries: [RECORDS_FOLDER, HELD_LOCATION_FILE, AUTHORISED_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, heldLocationFile, authorisedFile] = paths.value;

    const request: Parameters<typeof readRecords>[0] = {
      recordsFolder,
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
      checks: [CAST_CHECK],
      recipes: [],
      cases: [],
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
            record: { ...UNKNOWN_CASE_LOCATION, file: heldLocationFile },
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
    const paths = everyOk({
      entries: [RECORDS_FOLDER, DEBT_FILE, BROKEN_JSON] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, debtFile, brokenJson] = paths.value;

    const records = readRecords({
      recordsFolder,
      documents: [],
      symptoms: [CLAIMED_TYPE],
      checks: [],
      recipes: [],
      cases: [],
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
          { file: brokenJson, document: { records: [] } },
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
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const records = readRecords({
      recordsFolder: recordsFolder.value,
      documents: [],
      symptoms: [CLAIMED_TYPE],
      checks: [],
      recipes: [],
      cases: [],
      namedBans: [],
      base: {
        measured: "no",
        base: { state: "git-failed", revision: "origin/main", gitMessage: "fatal: bad revision" },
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
          base: { state: "git-failed", revision: "origin/main", gitMessage: "fatal: bad revision" },
        },
      },
    });
  });

  it("refuses a second record of one kind on one symptom and site, naming the first", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const record = { answers: "claimed-type", file: "src/a.ts" };

    const records = readRecords({
      recordsFolder: recordsFolder.value,
      documents: [{ file: debtFile.value, document: { version: 2, records: [record, record] } }],
      symptoms: [CLAIMED_TYPE],
      checks: [],
      recipes: [],
      cases: [],
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        records: [
          {
            place: { file: debtFile.value, index: 0 },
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
            place: { file: debtFile.value, index: 1 },
            refusals: [{ kind: "duplicate", of: { file: debtFile.value, index: 0 } }],
          },
        ],
        notes: [],
        base: { measured: "no", base: { state: "not-given" } },
      },
    });
  });

  it("reads two records of one kind on two checks of one symptom at one site as two records", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const records = readRecords({
      recordsFolder: recordsFolder.value,
      documents: [
        {
          file: debtFile.value,
          document: {
            version: 2,
            records: [
              { answers: "claimed-type#cast-expressions", file: "src/a.ts" },
              { answers: "claimed-type#non-null-assertions", file: "src/a.ts" },
            ],
          },
        },
      ],
      symptoms: [CLAIMED_TYPE],
      checks: [CAST_CHECK, NON_NULL_CHECK],
      recipes: [],
      cases: [],
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        records: [
          {
            place: { file: debtFile.value, index: 0 },
            record: {
              kind: "debt",
              symptom: { ruleSet: "hone", name: "claimed-type" },
              reach: {
                reaches: "one-check",
                check: { name: "cast-expressions", symptom: CLAIMED_TYPE_ADDRESS },
              },
              file: "src/a.ts",
              holding: { held: "stated" },
            },
          },
          {
            place: { file: debtFile.value, index: 1 },
            record: {
              kind: "debt",
              symptom: { ruleSet: "hone", name: "claimed-type" },
              reach: {
                reaches: "one-check",
                check: { name: "non-null-assertions", symptom: CLAIMED_TYPE_ADDRESS },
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

  it("reads a record on a whole symptom and one on a check of it, at one site, as two records", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const records = readRecords({
      recordsFolder: recordsFolder.value,
      documents: [
        {
          file: debtFile.value,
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
      checks: [CAST_CHECK],
      recipes: [],
      cases: [],
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        records: [
          {
            place: { file: debtFile.value, index: 0 },
            record: {
              kind: "debt",
              symptom: { ruleSet: "hone", name: "claimed-type" },
              reach: WHOLE_SYMPTOM,
              file: "src/a.ts",
              holding: { held: "stated" },
            },
          },
          {
            place: { file: debtFile.value, index: 1 },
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
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");

    const entry = {
      answers: "claimed-type#no-such-check",
      file: "src/held.ts",
      carried: { kind: "authorised-location" },
    };

    const records = readRecords({
      recordsFolder: recordsFolder.value,
      documents: [{ file: authorisedFile.value, document: { version: 2, records: [entry] } }],
      symptoms: [CLAIMED_TYPE],
      checks: [],
      recipes: [],
      cases: [],
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "ok",
      value: {
        records: [
          {
            place: { file: authorisedFile.value, index: 0 },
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
            place: { file: authorisedFile.value, index: 0 },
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
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");

    const records = readRecords({
      recordsFolder: recordsFolder.value,
      documents: [
        {
          file: authorisedFile.value,
          document: {
            version: 2,
            records: [
              {
                answers: "claimed-type#no-such-check",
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
      checks: [],
      recipes: [],
      cases: [],
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toMatchObject({
      outcome: "ok",
      value: {
        notes: [
          {
            place: { file: authorisedFile.value, index: 0 },
            note: {
              kind: "unknown-check",
              symptom: { ruleSet: "hone", name: "claimed-type" },
              check: "no-such-check",
            },
          },
          {
            place: { file: authorisedFile.value, index: 0 },
            note: { kind: "unknown-case", case: "needs-it-here", owes: "declared-not-asserted" },
          },
        ],
      },
    });
  });

  it("refuses a second record of one kind on one check and site, naming the first", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const record = { answers: "claimed-type#cast-expressions", file: "src/a.ts" };

    const records = readRecords({
      recordsFolder: recordsFolder.value,
      documents: [{ file: debtFile.value, document: { version: 2, records: [record, record] } }],
      symptoms: [CLAIMED_TYPE],
      checks: [CAST_CHECK],
      recipes: [],
      cases: [],
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toMatchObject({
      outcome: "ok",
      value: {
        refused: [
          {
            place: { file: debtFile.value, index: 1 },
            refusals: [{ kind: "duplicate", of: { file: debtFile.value, index: 0 } }],
          },
        ],
      },
    });
  });

  it("holds two records the same only when each field of their identity is the same, never by joined text", () => {
    const paths = everyOk({ entries: [A_B, A] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [aB, a] = paths.value;

    const identity = sameRecordIdentity({
      left: {
        kind: "authorised-location",
        symptom: { ruleSet: "hone", name: "claimed-type" },
        reach: { reaches: "one-check", check: CAST_CHECK },
        file: aB,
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
        file: a,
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
  const IDS_FILE = "src/adapters/ids.ts";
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
    const paths = everyOk({
      entries: [RECORDS_FOLDER, IDS_FILE, OUTSIDE_IMPORT_RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, idsFile, outsideImportRecordsFile] = paths.value;
    const request: Parameters<typeof readRecords>[0] = {
      recordsFolder,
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
      checks: [OUTSIDE_IMPORT_CHECK],
      recipes: [],
      cases: [],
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
          {
            place: { file: outsideImportRecordsFile, index: 0 },
            record: { ...UUID_LOCATION, file: idsFile },
          },
          {
            place: { file: outsideImportRecordsFile, index: 1 },
            record: {
              ...UUID_LOCATION,
              file: idsFile,
              holding: {
                ...UUID_LOCATION.holding,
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
    const paths = everyOk({
      entries: [RECORDS_FOLDER, IDS_FILE, OUTSIDE_IMPORT_RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, idsFile, outsideImportRecordsFile] = paths.value;
    const carriedUuid = { ...CARRIED_IMPORT_LOCATION, outsideParty: "uuid" };
    const request: Parameters<typeof readRecords>[0] = {
      recordsFolder,
      documents: [
        {
          file: outsideImportRecordsFile,
          document: { version: 2, records: [carriedUuid, carriedUuid] },
        },
      ],
      symptoms: [OUTSIDE_IMPORT_SYMPTOM],
      checks: [OUTSIDE_IMPORT_CHECK],
      recipes: [],
      cases: [],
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
          {
            place: { file: outsideImportRecordsFile, index: 0 },
            record: { ...UUID_LOCATION, file: idsFile },
          },
        ],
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
      file: "hone-records/debt/claimed-type.json",
    },
    {
      symptom: { ruleSet: "hone", name: "text-past-its-reader" },
      file: "hone-records/debt/text-past-its-reader.json",
    },
  ] as const)("accepts debt on $symptom.name: debt is debt, not blockers", ({ symptom, file }) => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const recordsFile = createRepoPath(file);
    assert(recordsFile.outcome === "ok");

    const records = readRecords({
      recordsFolder: recordsFolder.value,
      documents: [
        {
          file: recordsFile.value,
          document: { version: 2, records: [{ answers: symptom.name, file: "src/held.ts" }] },
        },
      ],
      symptoms: [CLAIMED_TYPE, TEXT_PAST_ITS_READER],
      checks: [],
      recipes: [],
      cases: [],
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toMatchObject({
      outcome: "ok",
      value: {
        records: [{ record: { kind: "debt", symptom: { name: symptom.name } } }],
        refused: [],
      },
    });
  });

  it.each([
    {
      symptom: CLAIMED_TYPE,
      answers: "claimed-type#cast-expressions",
      file: "hone-records/authorised-locations/claimed-type.json",
    },
    {
      symptom: TEXT_PAST_ITS_READER,
      answers: "text-past-its-reader#json-parse",
      file: "hone-records/authorised-locations/text-past-its-reader.json",
    },
  ] as const)(
    "never refuses an authorised location for being on $symptom.name",
    ({ symptom, answers, file }) => {
      const recordsFolder = createRepoPath(RECORDS_FOLDER);
      assert(recordsFolder.outcome === "ok");

      const recordsFile = createRepoPath(file);
      assert(recordsFile.outcome === "ok");

      const reading = readRecords({
        recordsFolder: recordsFolder.value,
        documents: [
          {
            file: recordsFile.value,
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
        symptoms: [CLAIMED_TYPE, TEXT_PAST_ITS_READER],
        checks: [CAST_CHECK],
        recipes: [],
        cases: [],
        namedBans: [],
        base: UNMEASURED,
      });

      expect(reading).toMatchObject({
        outcome: "ok",
        value: {
          records: [{ record: { kind: "authorised-location", symptom: { name: symptom.name } } }],
          refused: [],
        },
      });
    },
  );

  it("refuses a document that is not version 2, with the form's issues as values", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const records = readRecords({
      recordsFolder: recordsFolder.value,
      documents: [{ file: debtFile.value, document: { version: 1, records: [] } }],
      symptoms: [],
      checks: [],
      recipes: [],
      cases: [],
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "document-refused",
          file: debtFile.value,
          issues: [{ path: ["version"], message: expect.any(String) }],
        },
      ],
    });
  });

  it("refuses a file that is not a records file", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const claimedTypeJson = createRepoPath("hone-records/carve-outs/claimed-type.json");
    assert(claimedTypeJson.outcome === "ok");

    const file = claimedTypeJson.value;

    const records = readRecords({
      recordsFolder: recordsFolder.value,
      documents: [{ file, document: { version: 2, records: [] } }],
      symptoms: [],
      checks: [],
      recipes: [],
      cases: [],
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "failed",
      error: [{ kind: "not-a-records-file", file }],
    });
  });

  it("reads a team's debt in its rule set's folder as owed on the team's symptom", () => {
    const paths = everyOk({
      entries: [RECORDS_FOLDER, CLAIMED_TYPE_JSON, ADAPTER] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, file, adapter] = paths.value;

    const acme = { name: ruleSetNameOf("acme") };
    const teamClaimedType: Symptom = { ...CLAIMED_TYPE, ruleSet: acme };

    const records = readRecords({
      recordsFolder,
      documents: [
        {
          file,
          document: { version: 2, records: [{ answers: "claimed-type", file: adapter }] },
        },
      ],
      symptoms: [CLAIMED_TYPE, teamClaimedType],
      checks: [],
      recipes: [],
      cases: [],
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

  it("refuses a records file in the folder of a rule set the catalogue holds no symptom of, naming the rule set", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const claimedTypeJson = createRepoPath("hone-records/acme/debt/claimed-type.json");
    assert(claimedTypeJson.outcome === "ok");

    const file = claimedTypeJson.value;

    const records = readRecords({
      recordsFolder: recordsFolder.value,
      documents: [{ file, document: { version: 2, records: [] } }],
      symptoms: [CLAIMED_TYPE],
      checks: [],
      recipes: [],
      cases: [],
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toEqual({
      outcome: "failed",
      error: [{ kind: "unknown-rule-set", file, ruleSet: "acme" }],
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
    clauses: [],
    checks: [],
    namedBans: [],
  };

  const CLAIMED_TYPE_DOCUMENT = {
    version: 2,
    records: [{ answers: "claimed-type", file: "src/a.ts" }],
  };

  it("reads records under the records folder it is handed", () => {
    const paths = everyOk({
      entries: [HANDED_FOLDER, "config/records/debt/claimed-type.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, file] = paths.value;

    const reading = createRecordsReader({ recordsFolder }).recordsReadingOf({
      documents: [{ file, document: CLAIMED_TYPE_DOCUMENT }],
      catalogue: CLAIMED_TYPE_CATALOGUE,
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

  it("refuses a records file outside the records folder it is handed", () => {
    const paths = everyOk({
      entries: [HANDED_FOLDER, "hone-records/debt/claimed-type.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, file] = paths.value;

    const reading = createRecordsReader({ recordsFolder }).recordsReadingOf({
      documents: [{ file, document: CLAIMED_TYPE_DOCUMENT }],
      catalogue: CLAIMED_TYPE_CATALOGUE,
      base: UNMEASURED,
    });

    expect(reading).toEqual({ outcome: "failed", error: [{ kind: "not-a-records-file", file }] });
  });
});

it("keeps readable landing records and marks incomplete evidence when a landing row is refused", () => {
  const recordsFolder = createRepoPath(RECORDS_FOLDER);
  assert(recordsFolder.outcome === "ok");

  const debtFile = createRepoPath(DEBT_FILE);
  assert(debtFile.outcome === "ok");

  const good = { answers: "claimed-type#cast-expressions", file: "src/cart.ts", findings: 2 };
  const bad = { answers: "claimed-type#cast-expressions", file: "src/order.ts", findings: -1 };
  const documents = [{ file: debtFile.value, document: { version: 2, records: [good, bad] } }];

  const read = readRecords({
    recordsFolder: recordsFolder.value,
    documents: [],
    base: { measured: "yes", documents, unmapped: [] },
    symptoms: [CLAIMED_TYPE],
    checks: [CAST_CHECK],
    recipes: [],
    cases: [],
    namedBans: [],
  });

  expect(read).toMatchObject({
    outcome: "ok",
    value: {
      base: {
        measured: "partial",
        placements: [
          {
            place: { file: debtFile.value, index: 0 },
            record: { file: "src/cart.ts", findings: 2 },
          },
        ],
      },
    },
  });
});
