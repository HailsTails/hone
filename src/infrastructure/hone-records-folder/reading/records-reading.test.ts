import { assert, describe, expect, it } from "vitest";

import {
  createRuleContent,
  type RuleSetContent,
} from "../../../domain/language-layer/rule-content.ts";
import type {
  Case,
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
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { createRecordsReader, readRecords } from "./records-reading.ts";

const NO_ITEMS: RuleSetContent["catalogue"] = {
  symptoms: [],
  checks: [],
  recipes: [],
  cases: [],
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

const createCastCheck = (request: { readonly castExpressions: ClauseAddress }): Check => ({
  name: "cast-expressions",
  symptom: { ruleSet: "hone", name: "claimed-type" },
  page: "claimed-type/cast-expressions.md",
  clause: request.castExpressions,
  engines: [],
  forms: [],
  findingSpecifics: [],
});

const createNonNullCheck = (request: { readonly nonNullAssertions: ClauseAddress }): Check => ({
  name: "non-null-assertions",
  symptom: { ruleSet: "hone", name: "claimed-type" },
  page: "claimed-type/non-null-assertions.md",
  clause: request.nonNullAssertions,
  engines: [],
  forms: [],
  findingSpecifics: [],
});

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

const RECORDS_ON_TWO_CHECKS = {
  version: 2,
  records: [
    { answers: "claimed-type#cast-expressions", file: "src/a.ts" },
    { answers: "claimed-type#non-null-assertions", file: "src/a.ts" },
  ],
};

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

const CAST_ADDRESSES = ["CD-2#cast-expressions", "CD-2#non-null-assertions"] as const;

const DEBT_PATHS = [DEBT_FILE, RECORDS_FOLDER] as const;

describe("readRecords", () => {
  it("places each record by its file and its index there", () => {
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [debtFile, recordsFolder] = paths.value;
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const records = readRecords({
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
    const paths = everyOk({
      entries: [TEXT_DEBT_FILE, DEBT_FILE, RECORDS_FOLDER] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [textDebtFile, debtFile, recordsFolder] = paths.value;
    const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE, TEXT_PAST_ITS_READER] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const records = readRecords({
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
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [debtFile, recordsFolder] = paths.value;
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const records = readRecords({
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
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [debtFile, recordsFolder] = paths.value;
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const records = readRecords({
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
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const castCheck = createCastCheck({ castExpressions: castExpressions.value });
    const paths = everyOk({
      entries: [AUTHORISED_FILE, RECORDS_FOLDER, "src/held.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [authorisedFile, recordsFolder, held] = paths.value;
    const unknownCaseLocation = { ...UNKNOWN_CASE_LOCATION, file: held };
    const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE], checks: [castCheck] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });
    const request: Parameters<typeof readRecords>[0] = {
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
    const paths = everyOk({
      entries: [RECORDS_FOLDER, DEBT_FILE, "hone-records/debt/broken.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, debtFile, brokenFile] = paths.value;
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const records = readRecords({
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
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const records = readRecords({
      documents: [],
      symptoms: [CLAIMED_TYPE],
      content,
      recordsFolder: recordsFolder.value,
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
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [debtFile, recordsFolder] = paths.value;
    const record = { answers: "claimed-type", file: "src/a.ts" };
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const records = readRecords({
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
    const addresses = everyOk({ entries: CAST_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [castExpressions, nonNullAssertions] = addresses.value;
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const catalogue = {
      ...NO_ITEMS,
      symptoms: [CLAIMED_TYPE],
      checks: [createCastCheck({ castExpressions }), createNonNullCheck({ nonNullAssertions })],
    };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const records = readRecords({
      ...catalogue,
      documents: [{ file: debtFile.value, document: RECORDS_ON_TWO_CHECKS }],
      content,
      recordsFolder: recordsFolder.value,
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
                check: {
                  name: "cast-expressions",
                  symptom: { ruleSet: "hone", name: "claimed-type" },
                },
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
                check: {
                  name: "non-null-assertions",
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

  it("reads a record on a whole symptom and one on a check of it, at one site, as two records", () => {
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const castCheck = createCastCheck({ castExpressions: castExpressions.value });
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [debtFile, recordsFolder] = paths.value;
    const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE], checks: [castCheck] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const records = readRecords({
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
    const paths = everyOk({
      entries: [AUTHORISED_FILE, RECORDS_FOLDER] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [authorisedFile, recordsFolder] = paths.value;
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
    const paths = everyOk({
      entries: [AUTHORISED_FILE, RECORDS_FOLDER] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [authorisedFile, recordsFolder] = paths.value;
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const records = readRecords({
      documents: [
        {
          file: authorisedFile,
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
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toMatchObject({
      outcome: "ok",
      value: {
        notes: [
          {
            place: { file: authorisedFile, index: 0 },
            note: {
              kind: "unknown-check",
              symptom: { ruleSet: "hone", name: "claimed-type" },
              check: "no-such-check",
            },
          },
          {
            place: { file: authorisedFile, index: 0 },
            note: { kind: "unknown-case", case: "needs-it-here", owes: "declared-not-asserted" },
          },
        ],
      },
    });
  });

  it("refuses a second record of one kind on one check and site, naming the first", () => {
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const castCheck = createCastCheck({ castExpressions: castExpressions.value });
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [debtFile, recordsFolder] = paths.value;
    const record = { answers: "claimed-type#cast-expressions", file: "src/a.ts" };
    const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE], checks: [castCheck] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const records = readRecords({
      documents: [{ file: debtFile, document: { version: 2, records: [record, record] } }],
      symptoms: [CLAIMED_TYPE],
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
    });

    expect(records).toMatchObject({
      outcome: "ok",
      value: {
        refused: [
          {
            place: { file: debtFile, index: 1 },
            refusals: [{ kind: "duplicate", of: { file: debtFile, index: 0 } }],
          },
        ],
      },
    });
  });

  it("holds two records the same only when each field of their identity is the same, never by joined text", () => {
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const castCheck = createCastCheck({ castExpressions: castExpressions.value });
    const files = everyOk({ entries: ["src/a b", "src/a"] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [spaced, plain] = files.value;

    const identity = sameRecordIdentity({
      left: {
        kind: "authorised-location",
        symptom: { ruleSet: "hone", name: "claimed-type" },
        reach: { reaches: "one-check", check: castCheck },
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
        reach: { reaches: "one-check", check: castCheck },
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
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const castCheck = createCastCheck({ castExpressions: castExpressions.value });
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");

    const identity = sameRecordIdentity({
      left: {
        kind: "authorised-location",
        symptom: { ruleSet: "hone", name: "claimed-type" },
        reach: { reaches: "one-check", check: castCheck },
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
        reach: { reaches: "one-check", check: castCheck },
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
    const paths = everyOk({
      entries: [OUTSIDE_IMPORT_RECORDS_FILE, RECORDS_FOLDER, ADAPTER] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [outsideImportRecordsFile, recordsFolder, adapter] = paths.value;
    const uuidLocation = { ...UUID_LOCATION, file: adapter };
    const catalogue = {
      ...NO_ITEMS,
      symptoms: [OUTSIDE_IMPORT_SYMPTOM],
      checks: [OUTSIDE_IMPORT_CHECK],
    };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });
    const request: Parameters<typeof readRecords>[0] = {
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
    const paths = everyOk({
      entries: [OUTSIDE_IMPORT_RECORDS_FILE, RECORDS_FOLDER, ADAPTER] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [outsideImportRecordsFile, recordsFolder, adapter] = paths.value;
    const uuidLocation = { ...UUID_LOCATION, file: adapter };
    const carriedUuid = { ...CARRIED_IMPORT_LOCATION, outsideParty: "uuid" };
    const catalogue = {
      ...NO_ITEMS,
      symptoms: [OUTSIDE_IMPORT_SYMPTOM],
      checks: [OUTSIDE_IMPORT_CHECK],
    };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });
    const request: Parameters<typeof readRecords>[0] = {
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
      const paths = everyOk({
        entries: [filePath, RECORDS_FOLDER] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [file, recordsFolder] = paths.value;
      const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE, TEXT_PAST_ITS_READER] };
      const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

      const records = readRecords({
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

      expect(records).toMatchObject({
        outcome: "ok",
        value: {
          records: [{ record: { kind: "debt", symptom: { name: symptom.name } } }],
          refused: [],
        },
      });
    },
  );

  it.each([
    {
      symptom: CLAIMED_TYPE,
      answers: "claimed-type#cast-expressions",
      filePath: AUTHORISED_FILE,
    },
    {
      symptom: TEXT_PAST_ITS_READER,
      answers: "text-past-its-reader#json-parse",
      filePath: AUTHORISED_TEXT_FILE,
    },
  ] as const)(
    "never refuses an authorised location for being on $symptom.name",
    ({ symptom, answers, filePath }) => {
      const castExpressions = createClauseAddress("CD-2#cast-expressions");
      assert(castExpressions.outcome === "ok");
      const castCheck = createCastCheck({ castExpressions: castExpressions.value });
      const paths = everyOk({
        entries: [filePath, RECORDS_FOLDER] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [file, recordsFolder] = paths.value;
      const content = createRuleContent({
        catalogues: [
          {
            ruleSet: TOOL_RULE_SET,
            catalogue: {
              ...NO_ITEMS,
              symptoms: [CLAIMED_TYPE, TEXT_PAST_ITS_READER],
              checks: [castCheck],
            },
          },
        ],
      });

      const reading = readRecords({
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
        symptoms: [CLAIMED_TYPE, TEXT_PAST_ITS_READER],
        content,
        recordsFolder,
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
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [debtFile, recordsFolder] = paths.value;
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS } }],
    });

    const records = readRecords({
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
          issues: [{ path: ["version"], message: expect.any(String) }],
        },
      ],
    });
  });

  it("refuses a file that is not a records file", () => {
    const paths = everyOk({
      entries: [RECORDS_FOLDER, "hone-records/carve-outs/claimed-type.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, file] = paths.value;
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS } }],
    });

    const records = readRecords({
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
    const paths = everyOk({
      entries: [ADAPTER, RECORDS_FOLDER, "hone-records/acme/debt/claimed-type.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [adapter, recordsFolder, file] = paths.value;
    const acme = { name: acmeRuleSet.value };
    const teamClaimedType: Symptom = { ...CLAIMED_TYPE, ruleSet: acme };
    const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE, teamClaimedType] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const records = readRecords({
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
    const paths = everyOk({
      entries: [RECORDS_FOLDER, "hone-records/debt/claimed-type.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, file] = paths.value;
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
    const paths = everyOk({
      entries: [RECORDS_FOLDER, "hone-records/debt/claimed-type.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, file] = paths.value;
    const carried = { kind: "file-carve-out", clause: "CD-2#cast-expressions", file: ADAPTER };
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const reading = readRecords({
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

  it("refuses a records file in the folder of a rule set the catalogue holds no symptom of, naming the rule set", () => {
    const paths = everyOk({
      entries: [RECORDS_FOLDER, "hone-records/acme/debt/claimed-type.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, file] = paths.value;
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const records = readRecords({
      documents: [{ file, document: { version: 2, records: [] } }],
      symptoms: [CLAIMED_TYPE],
      content,
      recordsFolder,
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
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: CLAIMED_TYPE_CATALOGUE }],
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

  const HONE_CASE: Case = {
    ruleSet: TOOL_RULE_SET,
    name: "needs-it-here",
    title: "Needs it here",
    standing: "accepted",
    owes: [],
  };

  const TEAM_AUTHORISED_DOCUMENT = {
    version: 2,
    records: [
      {
        answers: "claimed-type#cast-expressions",
        file: "src/held.ts",
        case: "needs-it-here",
        owes: "use-a-declared-type",
        whyChain: WHY_CHAIN,
      },
    ],
  };

  it("resolves an authorised location's case in its team when Hone also names that case", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const ruleSet = { name: acme.value };
    const clause = createClauseAddress("acme/CD-2#cast-expressions");
    assert(clause.outcome === "ok");
    const paths = everyOk({
      entries: [
        HANDED_FOLDER,
        "config/records/acme/authorised-locations/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, file] = paths.value;
    const principle = { ruleSet, name: "use-a-declared-type", title: "Use a declared type" };
    const teamCatalogue: SymptomCatalogue = {
      ...CLAIMED_TYPE_CATALOGUE,
      symptoms: [{ ...CLAIMED_TYPE, ruleSet }],
      checks: [
        {
          ...createCastCheck({ castExpressions: clause.value }),
          symptom: { ruleSet, name: "claimed-type" },
        },
      ],
      cases: [{ ...HONE_CASE, ruleSet, owes: [{ kind: "principle", principle }] }],
    };

    const reading = createRecordsReader({ recordsFolder }).recordsReadingOf({
      documents: [{ file, document: TEAM_AUTHORISED_DOCUMENT }],
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...CLAIMED_TYPE_CATALOGUE, cases: [HONE_CASE] } },
        { ruleSet, catalogue: teamCatalogue },
      ],
      base: UNMEASURED,
    });

    assert(reading.outcome === "ok");
    const [held] = reading.value.records;
    assert(held !== undefined);
    assert(held.record.kind === "authorised-location");
    expect(held.record.holding).toMatchObject({
      owing: {
        matches: "the-catalogue",
        case: { ruleSet: { name: "acme" }, name: "needs-it-here" },
        owes: { kind: "principle", ruleSet: { name: "acme" }, name: "use-a-declared-type" },
      },
    });
  });

  it("places the base's records under the records folder it is handed", () => {
    const paths = everyOk({
      entries: [HANDED_FOLDER, "config/records/debt/claimed-type.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, file] = paths.value;
    const documents = [{ file, document: CLAIMED_TYPE_DOCUMENT }];

    const reading = createRecordsReader({ recordsFolder }).recordsReadingOf({
      documents: [],
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: CLAIMED_TYPE_CATALOGUE }],
      base: { measured: "yes", documents, unmapped: [] },
    });

    expect(reading).toMatchObject({
      outcome: "ok",
      value: {
        base: {
          measured: "yes",
          placements: [{ place: { file, index: 0 }, record: { file: "src/a.ts" } }],
        },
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
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: CLAIMED_TYPE_CATALOGUE }],
      base: UNMEASURED,
    });

    expect(reading).toEqual({ outcome: "failed", error: [{ kind: "not-a-records-file", file }] });
  });
});

it("keeps readable landing records and marks incomplete evidence when a landing row is refused", () => {
  const castExpressions = createClauseAddress("CD-2#cast-expressions");
  assert(castExpressions.outcome === "ok");
  const castCheck = createCastCheck({ castExpressions: castExpressions.value });
  const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
  assert(paths.outcome === "ok");
  const [debtFile, recordsFolder] = paths.value;
  const good = { answers: "claimed-type#cast-expressions", file: "src/cart.ts", findings: 2 };
  const bad = { answers: "claimed-type#cast-expressions", file: "src/order.ts", findings: -1 };
  const documents = [{ file: debtFile, document: { version: 2, records: [good, bad] } }];
  const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE], checks: [castCheck] };
  const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

  const read = readRecords({
    documents: [],
    base: { measured: "yes", documents, unmapped: [] },
    symptoms: [CLAIMED_TYPE],
    content,
    recordsFolder,
    namedBans: [],
  });

  expect(read).toMatchObject({
    outcome: "ok",
    value: {
      base: {
        measured: "partial",
        placements: [
          {
            place: { file: debtFile, index: 0 },
            record: { file: "src/cart.ts", findings: 2 },
          },
        ],
      },
    },
  });
});
