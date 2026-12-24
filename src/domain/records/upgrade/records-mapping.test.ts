import { assert, describe, expect, it } from "vitest";

import type {
  Check,
  CheckAddress,
  Engine,
  Symptom,
  AuthorisedLocationKind,
} from "../../language-layer/symptom-catalogue.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import type { ClauseAddress } from "../../rule-set/clause-address-types.ts";
import { clauseAddressText, createClauseIndex } from "../../rule-set/clause-address.ts";
import { createClauseAddress } from "../../rule-set/create-clause-address.ts";
import { createRuleSetName } from "../../rule-set/create-rule-set-name.ts";
import type { InheritedDebtProvenance } from "../discipline-exceptions/exception-record.ts";
import type { ClauseChecks } from "./clause-checks.ts";
import {
  type AuthorisedClauseCheck,
  type CarriedEntry,
  type CarveOutAnswer,
  createMappedRecords,
  type LocationAnswer,
  type PlacedRecordLine,
  type RecordInput,
} from "./records-mapping.ts";

const AUTHORISED_LOCATION: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const WALKER: Engine = { name: "walker" };

const ESLINT: Engine = { name: "eslint" };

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

const REBINDING: Symptom = { ...LOOP_KEYWORD, name: "rebinding", title: "Rebinding" };

const LOOP_KEYWORD_LOOPS = {
  name: "loops",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/loops.md",
  engines: [WALKER, ESLINT],
  forms: [],
  findingSpecifics: [],
} satisfies Check;

const CATALOGUE_LOOP_KEYWORD_TEST_BODY = {
  name: "test-body",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/test-body.md",
  engines: [WALKER],
  forms: ["a-for-loop"],
  findingSpecifics: [],
} satisfies Check;

const CATALOGUE_REBINDING_TEST_BODY = {
  name: "test-body",
  symptom: REBINDING,
  page: "rebinding/test-body.md",
  engines: [WALKER],
  forms: ["a-let"],
  findingSpecifics: [],
} satisfies Check;

const AUDIT = "walker" as const;

const SRC_A = "src/a.ts";

const RECORDS_FOLDER = "hone-records";

const REBINDING_CHECK = {
  ...LOOP_KEYWORD_LOOPS,
  name: "test-body",
  symptom: { ...LOOP_KEYWORD_LOOPS.symptom, name: "rebinding" },
} satisfies Check;

const LOOP_KEYWORD_TEST_BODY = {
  ...LOOP_KEYWORD_LOOPS,
  name: "test-body",
} satisfies Check;

const WHY = {
  why: "a loop was written",
  because: "it was quicker",
  evidence: "the commit",
} as const;

const WHY_CHAIN = {
  whys: [WHY, WHY, WHY, WHY, WHY],
  rootCause: "no rule at the time",
  owner: "the team",
} as const;

const LOOPS_ADDRESS: CheckAddress = {
  name: "loops",
  symptom: { ruleSet: "hone", name: "loop-keyword" },
};

const LOOP_KEYWORD_TEST_BODY_ADDRESS: CheckAddress = {
  name: "test-body",
  symptom: { ruleSet: "hone", name: "loop-keyword" },
};

const REBINDING_ADDRESS: CheckAddress = {
  name: "test-body",
  symptom: { ruleSet: "hone", name: "rebinding" },
};

const createStatedDebtLine = (
  request: Pick<PlacedRecordLine, "clause" | "file" | "check">,
): PlacedRecordLine => ({
  recordKind: "file-carve-out",
  clause: request.clause,
  file: request.file,
  newKind: "debt",
  check: request.check,
  holding: "stated",
});

const createCarriedDebtLine = (
  request: Pick<PlacedRecordLine, "clause" | "file" | "check">,
): PlacedRecordLine => ({
  recordKind: "file-carve-out",
  clause: request.clause,
  file: request.file,
  newKind: "debt",
  check: request.check,
  holding: "carried",
});

const createCarriedLocationLine = (
  request: Pick<PlacedRecordLine, "clause" | "file" | "check">,
): PlacedRecordLine => ({
  recordKind: "authorised-location",
  clause: request.clause,
  file: request.file,
  newKind: "authorised-location",
  check: request.check,
  holding: "carried",
});

const createLegacyLoopInput = (request: {
  readonly clause: ClauseAddress;
  readonly file: RepoPath;
  readonly answer: CarveOutAnswer;
}): RecordInput => ({
  kind: "file-carve-out",
  record: {
    kind: "file-carve-out",
    clause: request.clause,
    mechanism: AUDIT,
    file: request.file,
    reason: "legacy loop",
  },
  entry: {
    kind: "file-carve-out",
    clause: clauseAddressText({ address: request.clause }),
    file: request.file,
    reason: "legacy loop",
  },
  answer: request.answer,
});

const TESTS_NEED_IT_ENTRY = {
  kind: "authorised-location",
  clause: "CD-27#test-body-logic",
  file: "src/a.ts",
  reason: "the tests need it",
} as const;

const createBareLoopsInput = (request: {
  readonly clause: ClauseAddress;
  readonly file: RepoPath;
  readonly answer: CarveOutAnswer;
}): RecordInput => ({
  kind: "file-carve-out",
  record: { kind: "file-carve-out", clause: request.clause, mechanism: AUDIT, file: request.file },
  entry: {
    kind: "file-carve-out",
    clause: clauseAddressText({ address: request.clause }),
    file: request.file,
  },
  answer: request.answer,
});

const createLocationInput = (request: {
  readonly clause: ClauseAddress;
  readonly file: RepoPath;
  readonly entry: CarriedEntry;
  readonly answer: LocationAnswer;
}): RecordInput => ({
  kind: "authorised-location",
  record: { clause: request.clause, file: request.file },
  entry: request.entry,
  answer: request.answer,
});

const WHOLE_CLAUSE = { reach: "whole-clause" } as const;

const createFixtures = (clauses: {
  readonly loops: ClauseAddress;
  readonly testBody: ClauseAddress;
}) => {
  const clauseChecks: ClauseChecks<AuthorisedClauseCheck> = createClauseIndex({
    entries: [
      [clauses.loops, [{ ...LOOP_KEYWORD_LOOPS, heldSymptom: LOOP_KEYWORD }]],
      [
        clauses.testBody,
        [
          { ...CATALOGUE_LOOP_KEYWORD_TEST_BODY, heldSymptom: LOOP_KEYWORD },
          { ...CATALOGUE_REBINDING_TEST_BODY, heldSymptom: REBINDING },
        ],
      ],
    ],
  });
  const findingsOnLoops = { credit: "findings", checks: [LOOP_KEYWORD_LOOPS] } as const;
  const clauseWideOnLoops = {
    kind: "clause-wide-carve-out",
    record: {
      kind: "clause-wide-carve-out",
      clause: clauses.loops,
      mechanism: AUDIT,
      reason: "generated code",
      whyChain: WHY_CHAIN,
    },
  } as const;

  return {
    clauseChecks,
    findingsOnLoops,
    clauseWideOnLoops,
  };
};

describe("createMappedRecords carrying a file carve-out as stated debt", () => {
  it("writes a debt at the check the carve-out answered in the file, its reason as the note", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks, findingsOnLoops } = createFixtures({
      loops: loops.value,
      testBody: testBody.value,
    });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const loopsInput = createLegacyLoopInput({
      clause: loops.value,
      file: srcA.value,
      answer: findingsOnLoops,
    });
    const statedLine = createStatedDebtLine({
      clause: loops.value,
      file: srcA.value,
      check: LOOPS_ADDRESS,
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [loopsInput],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/debt/loop-keyword.json",
            version: 2,
            records: [{ answers: "loop-keyword#loops", file: "src/a.ts", note: "legacy loop" }],
          },
        ],
        lines: [statedLine],
      },
    });
  });

  it("writes a team check's debt in its rule set's records folder", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks } = createFixtures({ loops: loops.value, testBody: testBody.value });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");

    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");

    const teamLoops: Check = {
      ...LOOP_KEYWORD_LOOPS,
      symptom: { ...LOOP_KEYWORD, ruleSet: { name: acme.value } },
    };
    const loopsInput = createLegacyLoopInput({
      clause: loops.value,
      file: srcA.value,
      answer: { credit: "findings", checks: [teamLoops] },
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [loopsInput],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/acme/debt/loop-keyword.json",
            version: 2,
            records: [{ answers: "loop-keyword#loops", file: "src/a.ts", note: "legacy loop" }],
          },
        ],
        lines: [
          {
            recordKind: "file-carve-out",
            clause: loops.value,
            file: srcA.value,
            newKind: "debt",
            check: {
              name: "loops",
              symptom: { ruleSet: { name: acme.value }, name: "loop-keyword" },
            },
            holding: "stated",
          },
        ],
      },
    });
  });

  it("writes no note for a carve-out that gave no reason", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks, findingsOnLoops } = createFixtures({
      loops: loops.value,
      testBody: testBody.value,
    });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const statedLine = createStatedDebtLine({
      clause: loops.value,
      file: srcA.value,
      check: LOOPS_ADDRESS,
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [
        {
          kind: "file-carve-out",
          record: {
            kind: "file-carve-out",
            clause: loops.value,
            mechanism: AUDIT,
            file: srcA.value,
          },
          entry: { kind: "file-carve-out", clause: "CD-15#loops", file: "src/a.ts" },
          answer: findingsOnLoops,
        },
      ],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/debt/loop-keyword.json",
            version: 2,
            records: [{ answers: "loop-keyword#loops", file: "src/a.ts" }],
          },
        ],
        lines: [statedLine],
      },
    });
  });

  it("writes the debt record for the check of a suppression a file carve-out held up, and lists it as a debt", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks } = createFixtures({ loops: loops.value, testBody: testBody.value });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");

    const keptForInterop = "kept for the legacy interop";
    const entry = {
      kind: "file-carve-out",
      clause: "CD-15#loops",
      file: "src/a.ts",
      reason: keptForInterop,
    } as const;
    const statedLine = createStatedDebtLine({
      clause: loops.value,
      file: srcA.value,
      check: LOOPS_ADDRESS,
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [
        {
          kind: "file-carve-out",
          record: {
            kind: "file-carve-out",
            clause: loops.value,
            mechanism: AUDIT,
            file: srcA.value,
            reason: keptForInterop,
          },
          entry,
          answer: { credit: "suppression-only", checks: [LOOP_KEYWORD_LOOPS] },
        },
      ],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/debt/loop-keyword.json",
            version: 2,
            records: [{ answers: "loop-keyword#loops", file: "src/a.ts", note: keptForInterop }],
          },
        ],
        lines: [statedLine],
      },
    });
  });

  it("writes one debt for a check that answered the carve-out twice", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks } = createFixtures({ loops: loops.value, testBody: testBody.value });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const loopsInput = createLegacyLoopInput({
      clause: loops.value,
      file: srcA.value,
      answer: { credit: "findings", checks: [LOOP_KEYWORD_LOOPS, LOOP_KEYWORD_LOOPS] },
    });
    const statedLine = createStatedDebtLine({
      clause: loops.value,
      file: srcA.value,
      check: LOOPS_ADDRESS,
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [loopsInput],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/debt/loop-keyword.json",
            version: 2,
            records: [{ answers: "loop-keyword#loops", file: "src/a.ts", note: "legacy loop" }],
          },
        ],
        lines: [statedLine],
      },
    });
  });

  it("writes a debt for each distinct check the carve-out answered, in the file of that check's symptom", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks } = createFixtures({ loops: loops.value, testBody: testBody.value });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const rebindingLine = createStatedDebtLine({
      clause: testBody.value,
      file: srcA.value,
      check: REBINDING_ADDRESS,
    });
    const loopsLine = createStatedDebtLine({
      clause: testBody.value,
      file: srcA.value,
      check: LOOPS_ADDRESS,
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [
        {
          kind: "file-carve-out",
          record: {
            kind: "file-carve-out",
            clause: testBody.value,
            mechanism: AUDIT,
            file: srcA.value,
            reason: "legacy",
          },
          entry: {
            kind: "file-carve-out",
            clause: "CD-27#test-body-logic",
            file: "src/a.ts",
            reason: "legacy",
          },
          answer: { credit: "findings", checks: [REBINDING_CHECK, LOOP_KEYWORD_LOOPS] },
        },
      ],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/debt/loop-keyword.json",
            version: 2,
            records: [{ answers: "loop-keyword#loops", file: "src/a.ts", note: "legacy" }],
          },
          {
            file: "hone-records/debt/rebinding.json",
            version: 2,
            records: [{ answers: "rebinding#test-body", file: "src/a.ts", note: "legacy" }],
          },
        ],
        lines: [rebindingLine, loopsLine],
      },
    });
  });
});

describe("createMappedRecords carrying what version 2 has no field for", () => {
  it("carries a file carve-out with a why chain word for word", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks, findingsOnLoops } = createFixtures({
      loops: loops.value,
      testBody: testBody.value,
    });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");

    const entry = {
      kind: "file-carve-out",
      clause: "CD-15#loops",
      file: "src/a.ts",
      reason: "legacy loop",
      whyChain: WHY_CHAIN,
    } as const;
    const carriedLine = createCarriedDebtLine({
      clause: loops.value,
      file: srcA.value,
      check: LOOPS_ADDRESS,
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [
        {
          kind: "file-carve-out",
          record: {
            kind: "file-carve-out",
            clause: loops.value,
            mechanism: AUDIT,
            file: srcA.value,
            reason: "legacy loop",
            whyChain: WHY_CHAIN,
          },
          entry,
          answer: findingsOnLoops,
        },
      ],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/debt/loop-keyword.json",
            version: 2,
            records: [{ answers: "loop-keyword#loops", file: "src/a.ts", carried: entry }],
          },
        ],
        lines: [carriedLine],
      },
    });
  });

  it("carries an inherited-debt carve-out, its provenance kept in the entry", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks, findingsOnLoops } = createFixtures({
      loops: loops.value,
      testBody: testBody.value,
    });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");

    const provenance: InheritedDebtProvenance = {
      kind: "inherited-debt",
      source: "the old repository",
      decision: "keep until rewritten",
    };
    const entry = {
      kind: "file-carve-out",
      clause: "CD-15#loops",
      file: "src/a.ts",
      provenance,
    } as const;
    const carriedLine = createCarriedDebtLine({
      clause: loops.value,
      file: srcA.value,
      check: LOOPS_ADDRESS,
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [
        {
          kind: "file-carve-out",
          record: {
            kind: "file-carve-out",
            clause: loops.value,
            mechanism: AUDIT,
            file: srcA.value,
            provenance,
          },
          entry,
          answer: findingsOnLoops,
        },
      ],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/debt/loop-keyword.json",
            version: 2,
            records: [{ answers: "loop-keyword#loops", file: "src/a.ts", carried: entry }],
          },
        ],
        lines: [carriedLine],
      },
    });
  });

  it("carries an authorised location nothing answered at each check of its clause, word for word", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks } = createFixtures({ loops: loops.value, testBody: testBody.value });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const locationInput = createLocationInput({
      clause: testBody.value,
      file: srcA.value,
      entry: TESTS_NEED_IT_ENTRY,
      answer: WHOLE_CLAUSE,
    });
    const loopKeywordLine = createCarriedLocationLine({
      clause: testBody.value,
      file: srcA.value,
      check: LOOP_KEYWORD_TEST_BODY_ADDRESS,
    });
    const rebindingLine = createCarriedLocationLine({
      clause: testBody.value,
      file: srcA.value,
      check: REBINDING_ADDRESS,
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [locationInput],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/authorised-locations/loop-keyword.json",
            version: 2,
            records: [
              { answers: "loop-keyword#test-body", file: "src/a.ts", carried: TESTS_NEED_IT_ENTRY },
            ],
          },
          {
            file: "hone-records/authorised-locations/rebinding.json",
            version: 2,
            records: [
              { answers: "rebinding#test-body", file: "src/a.ts", carried: TESTS_NEED_IT_ENTRY },
            ],
          },
        ],
        lines: [loopKeywordLine, rebindingLine],
      },
    });
  });

  it("carries an authorised location only at the check its findings named", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks } = createFixtures({ loops: loops.value, testBody: testBody.value });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const locationInput = createLocationInput({
      clause: testBody.value,
      file: srcA.value,
      entry: TESTS_NEED_IT_ENTRY,
      answer: { reach: "answered-checks", checks: [REBINDING_CHECK] },
    });
    const rebindingLine = createCarriedLocationLine({
      clause: testBody.value,
      file: srcA.value,
      check: REBINDING_ADDRESS,
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [locationInput],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/authorised-locations/rebinding.json",
            version: 2,
            records: [
              { answers: "rebinding#test-body", file: "src/a.ts", carried: TESTS_NEED_IT_ENTRY },
            ],
          },
        ],
        lines: [rebindingLine],
      },
    });
  });

  it("carries an authorised location at no check its findings named outside its clause", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks } = createFixtures({ loops: loops.value, testBody: testBody.value });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const locationInput = createLocationInput({
      clause: testBody.value,
      file: srcA.value,
      entry: TESTS_NEED_IT_ENTRY,
      answer: { reach: "answered-checks", checks: [LOOP_KEYWORD_LOOPS] },
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [locationInput],
    });

    expect(mapped).toStrictEqual({ outcome: "ok", value: { documents: [], lines: [] } });
  });

  it("carries an authorised location once at a check its findings named twice", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks } = createFixtures({ loops: loops.value, testBody: testBody.value });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const locationInput = createLocationInput({
      clause: testBody.value,
      file: srcA.value,
      entry: TESTS_NEED_IT_ENTRY,
      answer: { reach: "answered-checks", checks: [REBINDING_CHECK, REBINDING_CHECK] },
    });
    const rebindingLine = createCarriedLocationLine({
      clause: testBody.value,
      file: srcA.value,
      check: REBINDING_ADDRESS,
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [locationInput],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/authorised-locations/rebinding.json",
            version: 2,
            records: [
              { answers: "rebinding#test-body", file: "src/a.ts", carried: TESTS_NEED_IT_ENTRY },
            ],
          },
        ],
        lines: [rebindingLine],
      },
    });
  });

  it("carries an authorised location at the checks its findings named in the order they named them, a repeated check once", () => {
    const testBodyLogic = createClauseAddress("CD-27#test-body-logic");
    assert(testBodyLogic.outcome === "ok");
    const clauseChecks: ClauseChecks<AuthorisedClauseCheck> = createClauseIndex({
      entries: [
        [
          testBodyLogic.value,
          [
            { ...LOOP_KEYWORD_LOOPS, heldSymptom: LOOP_KEYWORD },
            { ...LOOP_KEYWORD_TEST_BODY, heldSymptom: LOOP_KEYWORD },
          ],
        ],
      ],
    });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const locationInput = createLocationInput({
      clause: testBodyLogic.value,
      file: srcA.value,
      entry: TESTS_NEED_IT_ENTRY,
      answer: {
        reach: "answered-checks",
        checks: [LOOP_KEYWORD_TEST_BODY, LOOP_KEYWORD_LOOPS, LOOP_KEYWORD_TEST_BODY],
      },
    });
    const testBodyLine = createCarriedLocationLine({
      clause: testBodyLogic.value,
      file: srcA.value,
      check: LOOP_KEYWORD_TEST_BODY_ADDRESS,
    });
    const loopsLine = createCarriedLocationLine({
      clause: testBodyLogic.value,
      file: srcA.value,
      check: LOOPS_ADDRESS,
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [locationInput],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/authorised-locations/loop-keyword.json",
            version: 2,
            records: [
              { answers: "loop-keyword#test-body", file: "src/a.ts", carried: TESTS_NEED_IT_ENTRY },
              { answers: "loop-keyword#loops", file: "src/a.ts", carried: TESTS_NEED_IT_ENTRY },
            ],
          },
        ],
        lines: [testBodyLine, loopsLine],
      },
    });
  });

  it("carries an authorised location at each of the two checks its findings named, in the file of each check's symptom", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks } = createFixtures({ loops: loops.value, testBody: testBody.value });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const locationInput = createLocationInput({
      clause: testBody.value,
      file: srcA.value,
      entry: TESTS_NEED_IT_ENTRY,
      answer: { reach: "answered-checks", checks: [REBINDING_CHECK, LOOP_KEYWORD_TEST_BODY] },
    });
    const rebindingLine = createCarriedLocationLine({
      clause: testBody.value,
      file: srcA.value,
      check: REBINDING_ADDRESS,
    });
    const loopKeywordLine = createCarriedLocationLine({
      clause: testBody.value,
      file: srcA.value,
      check: LOOP_KEYWORD_TEST_BODY_ADDRESS,
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [locationInput],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/authorised-locations/loop-keyword.json",
            version: 2,
            records: [
              { answers: "loop-keyword#test-body", file: "src/a.ts", carried: TESTS_NEED_IT_ENTRY },
            ],
          },
          {
            file: "hone-records/authorised-locations/rebinding.json",
            version: 2,
            records: [
              { answers: "rebinding#test-body", file: "src/a.ts", carried: TESTS_NEED_IT_ENTRY },
            ],
          },
        ],
        lines: [rebindingLine, loopKeywordLine],
      },
    });
  });

  it("carries an authorised location that has an existing-authorisation provenance, whole", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks } = createFixtures({ loops: loops.value, testBody: testBody.value });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");

    const provenance = { kind: "existing-authorisation", source: "the old repository" } as const;
    const entry = {
      kind: "authorised-location",
      clause: "CD-15#loops",
      file: "src/a.ts",
      reason: "ported",
      provenance,
    } as const;
    const carriedLine = createCarriedLocationLine({
      clause: loops.value,
      file: srcA.value,
      check: LOOPS_ADDRESS,
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [
        {
          kind: "authorised-location",
          record: { clause: loops.value, file: srcA.value },
          entry,
          answer: WHOLE_CLAUSE,
        },
      ],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/authorised-locations/loop-keyword.json",
            version: 2,
            records: [{ answers: "loop-keyword#loops", file: "src/a.ts", carried: entry }],
          },
        ],
        lines: [carriedLine],
      },
    });
  });
});

describe("createMappedRecords carrying an authorised location on outside imports", () => {
  const OUTSIDE_IMPORT_PAST_A_BOUNDARY: Symptom = {
    ...LOOP_KEYWORD,
    name: "outside-import-past-a-boundary",
    title: "Outside import past a boundary",
    correctUses: [
      {
        situation: "the adapter for that outside party",
        kind: AUTHORISED_LOCATION,
        binds: ["outside-party"],
      },
    ],
  };
  const IMPORT_CHECK = {
    name: "import-or-require",
    symptom: OUTSIDE_IMPORT_PAST_A_BOUNDARY,
    page: "outside-import-past-a-boundary/import-or-require.md",
    engines: [ESLINT],
    forms: [],
    findingSpecifics: ["outside-party"],
  } satisfies Check;
  const IDS_ENTRY = {
    kind: "authorised-location",
    clause: "CD-19#import-or-require",
    file: "src/adapters/ids.ts",
    reason: "the ids adapter",
  } as const;
  const IDS_FILE = "src/adapters/ids.ts";
  const IDS_RECORD = {
    answers: "outside-import-past-a-boundary#import-or-require",
    file: "src/adapters/ids.ts",
    carried: IDS_ENTRY,
  };
  const createImportFixtures = (importsClause: ClauseAddress) => {
    const importClauseChecks: ClauseChecks<AuthorisedClauseCheck> = createClauseIndex({
      entries: [
        [importsClause, [{ ...IMPORT_CHECK, heldSymptom: OUTSIDE_IMPORT_PAST_A_BOUNDARY }]],
      ],
    });
    const idsInput = {
      kind: "authorised-location",
      record: { clause: importsClause },
      entry: IDS_ENTRY,
      answer: WHOLE_CLAUSE,
    } as const;
    const idsLine = {
      recordKind: "authorised-location",
      clause: importsClause,
      file: "src/adapters/ids.ts",
      newKind: "authorised-location",
      check: {
        name: "import-or-require",
        symptom: { ruleSet: "hone", name: "outside-import-past-a-boundary" },
      },
      holding: "carried",
    };

    return { importClauseChecks, idsInput, idsLine };
  };

  it("carries one record for each confined package, in the order configured, then one for node modules", () => {
    const importsClause = createClauseAddress("CD-19#import-or-require");
    assert(importsClause.outcome === "ok");
    const { importClauseChecks, idsInput, idsLine } = createImportFixtures(importsClause.value);
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const idsFile = createRepoPath(IDS_FILE);
    assert(idsFile.outcome === "ok");

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: ["uuid", "zod"],
      versionOne: { clauseChecks: importClauseChecks },
      inputs: [{ ...idsInput, record: { ...idsInput.record, file: idsFile.value } }],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/authorised-locations/outside-import-past-a-boundary.json",
            version: 2,
            records: [
              { ...IDS_RECORD, outsideParty: "uuid" },
              { ...IDS_RECORD, outsideParty: "zod" },
              { ...IDS_RECORD, outsideParty: "node:" },
            ],
          },
        ],
        lines: [
          { ...idsLine, outsideParty: "uuid" },
          { ...idsLine, outsideParty: "zod" },
          { ...idsLine, outsideParty: "node:" },
        ],
      },
    });
  });

  it("carries one record for node modules alone when no package is confined", () => {
    const importsClause = createClauseAddress("CD-19#import-or-require");
    assert(importsClause.outcome === "ok");
    const { importClauseChecks, idsInput, idsLine } = createImportFixtures(importsClause.value);
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const idsFile = createRepoPath(IDS_FILE);
    assert(idsFile.outcome === "ok");

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks: importClauseChecks },
      inputs: [{ ...idsInput, record: { ...idsInput.record, file: idsFile.value } }],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/authorised-locations/outside-import-past-a-boundary.json",
            version: 2,
            records: [{ ...IDS_RECORD, outsideParty: "node:" }],
          },
        ],
        lines: [{ ...idsLine, outsideParty: "node:" }],
      },
    });
  });

  it("names no outside party on an authorised location whose symptom binds none, whatever is confined", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks } = createFixtures({ loops: loops.value, testBody: testBody.value });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const portedLoopsEntry = {
      kind: "authorised-location",
      clause: "CD-15#loops",
      file: "src/a.ts",
      reason: "ported",
    } as const;
    const locationInput = createLocationInput({
      clause: loops.value,
      file: srcA.value,
      entry: portedLoopsEntry,
      answer: WHOLE_CLAUSE,
    });
    const carriedLine = createCarriedLocationLine({
      clause: loops.value,
      file: srcA.value,
      check: LOOPS_ADDRESS,
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: ["uuid"],
      versionOne: { clauseChecks },
      inputs: [locationInput],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/authorised-locations/loop-keyword.json",
            version: 2,
            records: [
              { answers: "loop-keyword#loops", file: "src/a.ts", carried: portedLoopsEntry },
            ],
          },
        ],
        lines: [carriedLine],
      },
    });
  });

  it("refuses an authorised location on CD-14, whose clause has no check, whatever is confined", () => {
    const importsClause = createClauseAddress("CD-19#import-or-require");
    assert(importsClause.outcome === "ok");
    const noCheckClause = createClauseAddress("CD-14#value-objects");
    assert(noCheckClause.outcome === "ok");
    const { importClauseChecks } = createImportFixtures(importsClause.value);
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: ["uuid"],
      versionOne: { clauseChecks: importClauseChecks },
      inputs: [
        {
          kind: "authorised-location",
          record: { clause: noCheckClause.value, file: srcA.value },
          entry: {
            kind: "authorised-location",
            clause: "CD-14#value-objects",
            file: "src/a.ts",
            reason: "ported",
          },
          answer: WHOLE_CLAUSE,
        },
      ],
    });

    expect(mapped).toEqual({
      outcome: "failed",
      error: [{ kind: "clause-without-check", clause: "CD-14#value-objects" }],
    });
  });
});

describe("createMappedRecords carrying an authorised location whose symptom now binds a target type", () => {
  it("carries the location with no binding, leaving its target to be stated", () => {
    const casts = createClauseAddress("CD-1#casts");
    assert(casts.outcome === "ok");
    const claimedType: Symptom = {
      ...LOOP_KEYWORD,
      name: "claimed-type",
      title: "Claimed type",
      correctUses: [
        { situation: "the boundary parser", kind: AUTHORISED_LOCATION, binds: ["target-type"] },
      ],
    };
    const castCheck = {
      ...LOOP_KEYWORD_LOOPS,
      name: "unlisted-cast-site",
      symptom: claimedType,
      page: "claimed-type/unlisted-cast-site.md",
      findingSpecifics: ["target-type"],
    } satisfies Check;
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const entry = {
      kind: "authorised-location",
      clause: "CD-1#casts",
      file: "src/a.ts",
      reason: "rows are parsed here",
    } as const;
    const locationInput = createLocationInput({
      clause: casts.value,
      file: srcA.value,
      entry,
      answer: WHOLE_CLAUSE,
    });
    const carriedLine = createCarriedLocationLine({
      clause: casts.value,
      file: srcA.value,
      check: { name: "unlisted-cast-site", symptom: { ruleSet: "hone", name: "claimed-type" } },
    });
    const checks = createClauseIndex({
      entries: [[casts.value, [{ ...castCheck, heldSymptom: claimedType }]]],
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: ["uuid"],
      versionOne: { clauseChecks: checks },
      inputs: [locationInput],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/authorised-locations/claimed-type.json",
            version: 2,
            records: [
              { answers: "claimed-type#unlisted-cast-site", file: "src/a.ts", carried: entry },
            ],
          },
        ],
        lines: [carriedLine],
      },
    });
  });
});

describe("createMappedRecords leaving a clause-wide carve-out to the debt recorded by file", () => {
  it("writes no record for a clause-wide carve-out, and names its owner and its reason", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks, clauseWideOnLoops } = createFixtures({
      loops: loops.value,
      testBody: testBody.value,
    });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [clauseWideOnLoops],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [],
        lines: [
          {
            recordKind: "clause-wide-carve-out",
            clause: loops.value,
            newKind: "debt-by-file",
            reason: "generated code",
            owner: WHY_CHAIN.owner,
          },
        ],
      },
    });
  });

  it("writes the file carve-out on the same clause beside it", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks, clauseWideOnLoops } = createFixtures({
      loops: loops.value,
      testBody: testBody.value,
    });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const bareLoopsInput = createBareLoopsInput({
      clause: loops.value,
      file: srcA.value,
      answer: { credit: "findings", checks: [LOOP_KEYWORD_LOOPS] },
    });
    const statedLine = createStatedDebtLine({
      clause: loops.value,
      file: srcA.value,
      check: LOOPS_ADDRESS,
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [clauseWideOnLoops, bareLoopsInput],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/debt/loop-keyword.json",
            version: 2,
            records: [{ answers: "loop-keyword#loops", file: "src/a.ts" }],
          },
        ],
        lines: [
          {
            recordKind: "clause-wide-carve-out",
            clause: loops.value,
            newKind: "debt-by-file",
            reason: "generated code",
            owner: WHY_CHAIN.owner,
          },
          statedLine,
        ],
      },
    });
  });
});

describe("createMappedRecords carrying nothing for a carve-out that answers nothing", () => {
  it("writes no record for a stale file carve-out and names it as not carried", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks } = createFixtures({ loops: loops.value, testBody: testBody.value });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const loopsInput = createLegacyLoopInput({
      clause: loops.value,
      file: srcA.value,
      answer: { credit: "nothing" },
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [loopsInput],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [],
        lines: [
          {
            recordKind: "file-carve-out",
            clause: loops.value,
            file: srcA.value,
            newKind: "not-carried",
          },
        ],
      },
    });
  });

  it("writes no record for a file carve-out credited only by a suppression no record can hold, and names it as not carried", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks } = createFixtures({ loops: loops.value, testBody: testBody.value });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const loopsInput = createLegacyLoopInput({
      clause: loops.value,
      file: srcA.value,
      answer: { credit: "suppression-only", checks: [] },
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [loopsInput],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [],
        lines: [
          {
            recordKind: "file-carve-out",
            clause: loops.value,
            file: srcA.value,
            newKind: "not-carried",
          },
        ],
      },
    });
  });
});

describe("createMappedRecords refusing what carries over to nothing", () => {
  it("refuses an authorised location whose clause has no check", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const clauseChecks: ClauseChecks<AuthorisedClauseCheck> = createClauseIndex({ entries: [] });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [
        {
          kind: "authorised-location",
          record: { clause: loops.value, file: srcA.value },
          entry: {
            kind: "authorised-location",
            clause: "CD-15#loops",
            file: "src/a.ts",
            reason: "ported",
          },
          answer: WHOLE_CLAUSE,
        },
      ],
    });

    expect(mapped).toEqual({
      outcome: "failed",
      error: [{ kind: "clause-without-check", clause: "CD-15#loops" }],
    });
  });
});

describe("createMappedRecords refusing a symptom name that cannot name a records file", () => {
  it("refuses an authorised location at a check whose symptom name is not a records name, naming it", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");

    const check: Check = {
      ...LOOP_KEYWORD_LOOPS,
      symptom: { ...LOOP_KEYWORD_LOOPS.symptom, name: "Bad Name" },
    };
    const badNameClauseChecks: ClauseChecks<AuthorisedClauseCheck> = createClauseIndex({
      entries: [[loops.value, [{ ...check, heldSymptom: { ...LOOP_KEYWORD, name: "Bad Name" } }]]],
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks: badNameClauseChecks },
      inputs: [
        {
          kind: "authorised-location",
          record: { clause: loops.value, file: srcA.value },
          entry: {
            kind: "authorised-location",
            clause: "CD-15#loops",
            file: "src/a.ts",
            reason: "ported",
          },
          answer: WHOLE_CLAUSE,
        },
      ],
    });

    expect(mapped).toEqual({
      outcome: "failed",
      error: [{ kind: "records-name-refused", name: "Bad Name" }],
    });
  });
});

describe("createMappedRecords ordering", () => {
  it("sorts the documents by file and keeps the records of a file in the order they came", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks, findingsOnLoops } = createFixtures({
      loops: loops.value,
      testBody: testBody.value,
    });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcB = createRepoPath("src/b.ts");
    assert(srcB.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const srcBInput = createBareLoopsInput({
      clause: loops.value,
      file: srcB.value,
      answer: findingsOnLoops,
    });
    const srcAInput = createBareLoopsInput({
      clause: loops.value,
      file: srcA.value,
      answer: findingsOnLoops,
    });
    const rebindingLine = createStatedDebtLine({
      clause: testBody.value,
      file: srcB.value,
      check: REBINDING_ADDRESS,
    });
    const srcBLoopsLine = createStatedDebtLine({
      clause: loops.value,
      file: srcB.value,
      check: LOOPS_ADDRESS,
    });
    const srcALoopsLine = createStatedDebtLine({
      clause: loops.value,
      file: srcA.value,
      check: LOOPS_ADDRESS,
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [
        {
          kind: "file-carve-out",
          record: {
            kind: "file-carve-out",
            clause: testBody.value,
            mechanism: AUDIT,
            file: srcB.value,
          },
          entry: { kind: "file-carve-out", clause: "CD-27#test-body-logic", file: "src/b.ts" },
          answer: { credit: "findings", checks: [REBINDING_CHECK] },
        },
        srcBInput,
        srcAInput,
      ],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/debt/loop-keyword.json",
            version: 2,
            records: [
              { answers: "loop-keyword#loops", file: "src/b.ts" },
              { answers: "loop-keyword#loops", file: "src/a.ts" },
            ],
          },
          {
            file: "hone-records/debt/rebinding.json",
            version: 2,
            records: [{ answers: "rebinding#test-body", file: "src/b.ts" }],
          },
        ],
        lines: [rebindingLine, srcBLoopsLine, srcALoopsLine],
      },
    });
  });
});

describe("createMappedRecords lines", () => {
  it("names a stated debt by the kind and clause it came from, the file it covers and the symptom it now answers", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks, findingsOnLoops } = createFixtures({
      loops: loops.value,
      testBody: testBody.value,
    });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const loopsInput = createLegacyLoopInput({
      clause: loops.value,
      file: srcA.value,
      answer: findingsOnLoops,
    });
    const statedLine = createStatedDebtLine({
      clause: loops.value,
      file: srcA.value,
      check: LOOPS_ADDRESS,
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [loopsInput],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/debt/loop-keyword.json",
            version: 2,
            records: [{ answers: "loop-keyword#loops", file: "src/a.ts", note: "legacy loop" }],
          },
        ],
        lines: [statedLine],
      },
    });
  });

  it("gives an authorised location one carried line at each check of its clause", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks } = createFixtures({ loops: loops.value, testBody: testBody.value });
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const locationInput = createLocationInput({
      clause: testBody.value,
      file: srcA.value,
      entry: TESTS_NEED_IT_ENTRY,
      answer: WHOLE_CLAUSE,
    });
    const loopKeywordLine = createCarriedLocationLine({
      clause: testBody.value,
      file: srcA.value,
      check: LOOP_KEYWORD_TEST_BODY_ADDRESS,
    });
    const rebindingLine = createCarriedLocationLine({
      clause: testBody.value,
      file: srcA.value,
      check: REBINDING_ADDRESS,
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [locationInput],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "hone-records/authorised-locations/loop-keyword.json",
            version: 2,
            records: [
              { answers: "loop-keyword#test-body", file: "src/a.ts", carried: TESTS_NEED_IT_ENTRY },
            ],
          },
          {
            file: "hone-records/authorised-locations/rebinding.json",
            version: 2,
            records: [
              { answers: "rebinding#test-body", file: "src/a.ts", carried: TESTS_NEED_IT_ENTRY },
            ],
          },
        ],
        lines: [loopKeywordLine, rebindingLine],
      },
    });
  });
});

describe("createMappedRecords under the records folder it is handed", () => {
  const HANDED_FOLDER = "config/records";

  it("writes a carve-out's debt in the handed folder", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks, findingsOnLoops } = createFixtures({
      loops: loops.value,
      testBody: testBody.value,
    });
    const recordsFolder = createRepoPath(HANDED_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const statedLine = createStatedDebtLine({
      clause: loops.value,
      file: srcA.value,
      check: LOOPS_ADDRESS,
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [
        {
          kind: "file-carve-out",
          record: {
            kind: "file-carve-out",
            clause: loops.value,
            mechanism: AUDIT,
            file: srcA.value,
            reason: "legacy loop",
          },
          entry: { kind: "file-carve-out", clause: "CD-15#loops", file: "src/a.ts" },
          answer: findingsOnLoops,
        },
      ],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "config/records/debt/loop-keyword.json",
            version: 2,
            records: [{ answers: "loop-keyword#loops", file: "src/a.ts", note: "legacy loop" }],
          },
        ],
        lines: [statedLine],
      },
    });
  });

  it("writes an authorised location in the handed folder", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const { clauseChecks } = createFixtures({ loops: loops.value, testBody: testBody.value });
    const recordsFolder = createRepoPath(HANDED_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const entry = {
      kind: "authorised-location",
      clause: "CD-27#test-body-logic",
      file: "src/a.ts",
    } as const;
    const rebindingLine = createCarriedLocationLine({
      clause: testBody.value,
      file: srcA.value,
      check: REBINDING_ADDRESS,
    });

    const mapped = createMappedRecords({
      recordsFolder: recordsFolder.value,
      confinedOutsideDependencies: [],
      versionOne: { clauseChecks },
      inputs: [
        {
          kind: "authorised-location",
          record: { clause: testBody.value, file: srcA.value },
          entry,
          answer: { reach: "answered-checks", checks: [REBINDING_CHECK] },
        },
      ],
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        documents: [
          {
            file: "config/records/authorised-locations/rebinding.json",
            version: 2,
            records: [{ answers: "rebinding#test-body", file: "src/a.ts", carried: entry }],
          },
        ],
        lines: [rebindingLine],
      },
    });
  });
});
