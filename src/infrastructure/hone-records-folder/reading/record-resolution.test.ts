import { assert, describe, expect, it } from "vitest";

import {
  createRuleContent,
  type RuleSetContent,
} from "../../../domain/language-layer/rule-content.ts";
import type {
  Case,
  Check,
  Principle,
  Recipe,
  Rule,
  Symptom,
  AuthorisedLocationKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type {
  HeldAs,
  OutsideParty,
  SymptomReach,
} from "../../../domain/records/hone-records/hone-record.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import type { ReadonlyJsonValue } from "../../../domain/settings/json-values/json-value.ts";
import type { CarriedBase } from "./carried-standing.ts";
import { createOwing, createRecord } from "./record-resolution.ts";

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

const THE_TYPE_CHECKER_PROVES_IT: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "the-type-checker-proves-it",
  title: "The type checker proves it",
};

const TESTS_ARE_OURS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "tests-are-ours",
  title: "Tests are ours",
};

const DECLARED_NOT_ASSERTED: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "declared-not-asserted",
  title: "Declared, not asserted",
  principle: THE_TYPE_CHECKER_PROVES_IT,
  standing: "accepted",
};

const STRAIGHT_THROUGH_TESTS: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "straight-through-tests",
  title: "Straight-through tests",
  principle: TESTS_ARE_OURS,
  standing: "accepted",
};

const WRITTEN_OUT_ANSWERS: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "written-out-answers",
  title: "Written-out answers",
  principle: TESTS_ARE_OURS,
  standing: "accepted",
};

const GIVES_A_VALUE_ITS_TYPE: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "gives-a-value-its-type",
  title: "Gives a value its type",
  standing: "accepted",
  owes: [
    { kind: "principle", principle: THE_TYPE_CHECKER_PROVES_IT },
    { kind: "rule", rule: DECLARED_NOT_ASSERTED },
  ],
};

const STATES_WHAT_THE_UNIT_GIVES_BACK: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "states-what-the-unit-gives-back-for-one-case-or-several",
  title: "States what the unit gives back, for one case or several",
  standing: "accepted",
  owes: [
    { kind: "principle", principle: TESTS_ARE_OURS },
    { kind: "rule", rule: STRAIGHT_THROUGH_TESTS },
  ],
};

const STUB_WITH_VIFN: Recipe = {
  ruleSet: TOOL_RULE_SET,
  name: "stub-with-vi-fn",
  title: "Stub with vi.fn",
  standing: "accepted",
  reason: {
    text: "A stub states its answer, so the test reads what the unit is handed.",
    standing: "accepted",
  },
};

const AUTHORISED_LOCATION_KIND: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const CLAIMED_TYPE: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "claimed-type",
  title: "Claimed type",
  seen: "A cast.",
  mayIndicate: [
    { case: GIVES_A_VALUE_ITS_TYPE, points: [{ kind: "rule", rule: DECLARED_NOT_ASSERTED }] },
  ],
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

const TEXT_PAST_ITS_READER: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "text-past-its-reader",
  title: "Text past its reader",
  seen: "JSON text in a test.",
  mayIndicate: [
    {
      case: STATES_WHAT_THE_UNIT_GIVES_BACK,
      points: [{ kind: "rule", rule: WRITTEN_OUT_ANSWERS }],
    },
  ],
  breachUsuallySits: "in the test",
  recipes: [],
  correctUses: [{ situation: "one test site", kind: AUTHORISED_LOCATION_KIND, binds: [] }],
};

const BRANCH_IN_A_TEST: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "branch-in-a-test",
  title: "Branch in a test",
  seen: "An if in a test.",
  mayIndicate: [
    {
      case: STATES_WHAT_THE_UNIT_GIVES_BACK,
      points: [{ kind: "rule", rule: STRAIGHT_THROUGH_TESTS }],
    },
  ],
  breachUsuallySits: "in the test",
  recipes: [],
  correctUses: [],
};

const CAST_CHECK: Check = {
  name: "cast-expressions",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  page: "claimed-type/cast-expressions.md",
  engines: [],
  forms: [],
  findingSpecifics: [],
};

const TEST_BODY_CHECK: Check = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" },
  page: "branch-in-a-test/test-body.md",
  engines: [],
  forms: [
    {
      name: "branching-with-if",
      fix: "The test branches because the unit can return more than one shape. Give each outcome its own test or make the return type express the one outcome callers can rely on.",
    },
  ],
  findingSpecifics: [],
};

const WHOLE_SYMPTOM: SymptomReach = { reaches: "whole-symptom" };

const WHY_CHAIN = {
  whys: [
    {
      why: "Why does stripe-webhook.ts cast the parsed event to Stripe.Event?",
      because:
        "The Stripe SDK hands the webhook handler an untyped payload and its constructEvent returns the event typed only through its own declaration.",
      evidence: "src/adapters/stripe-webhook.ts:12.",
    },
    {
      why: "Why does the Stripe SDK hand the handler an untyped payload?",
      because:
        "Webhook bodies arrive as raw bytes over HTTP, and the signature check must run over those exact bytes before any parsing.",
      evidence: "https://stripe.com/docs/webhooks/signatures.",
    },
    {
      why: "Why must the signature check run over the raw bytes?",
      because:
        "Stripe signs the bytes it sent, so any reformatting by a parser would change them and break verification.",
      evidence: "https://stripe.com/docs/webhooks/signatures#verify-manually.",
    },
    {
      why: "Why does Stripe sign the bytes it sent rather than a parsed form?",
      because:
        "An HMAC over the transmitted body is the only form both ends can reproduce without agreeing a canonical serialisation.",
      evidence: "RFC 2104 defines HMAC over an octet string.",
    },
    {
      why: "Why can both ends reproduce only an HMAC over the transmitted body?",
      because:
        "JSON has no canonical serialisation, so key order and whitespace differ between producers, and only the octets on the wire are shared.",
      evidence: "RFC 8259 leaves member order and whitespace to the producer.",
    },
  ],
  rootCause:
    "JSON has no canonical serialisation, so the octets on the wire are the only shared form a signature can cover.",
  rootEvidence: "On 2026-11-20, RFC 8259 still leaves member order and whitespace to the producer.",
  readback:
    "JSON has no canonical serialisation, therefore Stripe signs the raw octets, therefore the SDK hands an untyped payload, therefore stripe-webhook.ts casts the parsed event to Stripe.Event.",
  owner: "owner decision on example/payments#12",
};

const UNMEASURED: CarriedBase = { measured: "no" };

const RECORDS_FOLDER = "hone-records";

const DEBT_FILE = "hone-records/debt/text-past-its-reader.json";

const AUTHORISED_FILE = "hone-records/authorised-locations/claimed-type.json";

const DEVIATIONS_FILE = "hone-records/deviations/stub-with-vi-fn.json";

const DEPENDENCIES_FILE = "hone-records/dependency-records.json";

const STATED_AUTHORISED_LOCATION = {
  answers: "claimed-type#cast-expressions",
  file: "src/adapters/stripe-webhook.ts",
  case: "gives-a-value-its-type",
  owes: "declared-not-asserted",
  whyChain: WHY_CHAIN,
};

const CARRIED_ENTRY = {
  kind: "authorised-location",
  clause: "CD-2#cast-expressions",
  file: "src/adapters/stripe-webhook.ts",
  reason: "The Stripe SDK types the event only through its declaration.",
  provenance: { kind: "existing-authorisation", source: "docs/decisions/0007-stripe.md" },
};

const CARRIED_AUTHORISED_LOCATION = {
  answers: "claimed-type#cast-expressions",
  file: "src/adapters/stripe-webhook.ts",
  carried: CARRIED_ENTRY,
};

const DEVIATION = {
  recipe: "stub-with-vi-fn",
  file: "src/sync/replay.test.ts",
  recipeReason: "A stub states its answer, so the test reads what the unit is handed.",
  reasonFails: "The replay is handed a stream whose answers depend on earlier calls.",
  evidence: "src/sync/replay.test.ts:40 calls next() four times.",
  ruleHolds: "Each answer is still written out in the fake's table.",
};

type BoundPartyRow = { readonly outsideParty: string; readonly party: OutsideParty };

type HeldEntryRow = { readonly held: HeldAs; readonly entry: ReadonlyJsonValue };

describe("createRecord, under the records folder it is handed", () => {
  it("reads a debt record filed under the records folder it is handed", () => {
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const debtFile = createRepoPath("config/records/debt/text-past-its-reader.json");
    assert(debtFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [TEXT_PAST_ITS_READER] } },
      ],
    });

    const record = createRecord({
      recordsFolder: recordsFolder.value,
      content,
      namedBans: [],
      base: UNMEASURED,
      file: debtFile.value,
      filedUnder: { kind: "debt", ruleSet: TOOL_RULE_SET },
      entry: { answers: "text-past-its-reader", file: "src/orders/charge-order.test.ts" },
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "debt",
        symptom: { ruleSet: TOOL_RULE_SET, name: "text-past-its-reader" },
        reach: WHOLE_SYMPTOM,
        file: "src/orders/charge-order.test.ts",
        holding: { held: "stated" },
      },
    });
  });
});

describe("createRecord, a deviation under the records folder it is handed", () => {
  it("reads a deviation filed under the records folder it is handed", () => {
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const deviationsFile = createRepoPath("config/records/deviations/stub-with-vi-fn.json");
    assert(deviationsFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, recipes: [STUB_WITH_VIFN] } },
      ],
    });

    const record = createRecord({
      recordsFolder: recordsFolder.value,
      content,
      namedBans: [],
      base: UNMEASURED,
      file: deviationsFile.value,
      filedUnder: { kind: "deviations", ruleSet: TOOL_RULE_SET },
      entry: DEVIATION,
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "deviation",
        recipe: { ruleSet: TOOL_RULE_SET, name: "stub-with-vi-fn" },
        file: "src/sync/replay.test.ts",
        reasonFails: "The replay is handed a stream whose answers depend on earlier calls.",
        evidence: "src/sync/replay.test.ts:40 calls next() four times.",
        ruleHolds: "Each answer is still written out in the fake's table.",
      },
    });
  });
});

describe("createRecord, a team's records in its rule set's folder", () => {
  const TEAM_DEBT_FILE = "hone-records/acme/debt/text-past-its-reader.json";

  it("reads a team's debt as owed on the team's symptom, not Hone's of the same name", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const teamTextPastItsReader: Symptom = {
      ...TEXT_PAST_ITS_READER,
      ruleSet: { name: acme.value },
    };
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const teamDebtFile = createRepoPath(TEAM_DEBT_FILE);
    assert(teamDebtFile.outcome === "ok");
    const catalogue = { ...NO_ITEMS, symptoms: [TEXT_PAST_ITS_READER, teamTextPastItsReader] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: teamDebtFile.value,
      filedUnder: { kind: "debt", ruleSet: { name: acme.value } },
      entry: { answers: "text-past-its-reader", file: "src/orders/charge-order.test.ts" },
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "debt",
        symptom: { ruleSet: { name: acme.value }, name: "text-past-its-reader" },
        reach: WHOLE_SYMPTOM,
        file: "src/orders/charge-order.test.ts",
        holding: { held: "stated" },
      },
    });
  });

  it("refuses a team's debt on a symptom only Hone has, naming it unknown", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const teamDebtFile = createRepoPath(TEAM_DEBT_FILE);
    assert(teamDebtFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [TEXT_PAST_ITS_READER] } },
      ],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: teamDebtFile.value,
      filedUnder: { kind: "debt", ruleSet: { name: acme.value } },
      entry: { answers: "text-past-its-reader", file: "src/orders/charge-order.test.ts" },
    });

    expect(record).toEqual({
      outcome: "failed",
      error: [{ kind: "unknown-symptom", symptom: "text-past-its-reader" }],
    });
  });
});

describe("createRecord, debt", () => {
  it("reads the plan's debt record, which states the symptom and the site and nothing more", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [TEXT_PAST_ITS_READER] } },
      ],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: debtFile.value,
      filedUnder: { kind: "debt", ruleSet: TOOL_RULE_SET },
      entry: { answers: "text-past-its-reader", file: "src/orders/charge-order.test.ts" },
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "debt",
        symptom: { ruleSet: TOOL_RULE_SET, name: "text-past-its-reader" },
        reach: WHOLE_SYMPTOM,
        file: "src/orders/charge-order.test.ts",
        holding: { held: "stated" },
      },
    });
  });

  it("keeps a debt record's optional note", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [TEXT_PAST_ITS_READER] } },
      ],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: debtFile.value,
      filedUnder: { kind: "debt", ruleSet: TOOL_RULE_SET },
      entry: {
        answers: "text-past-its-reader",
        file: "src/orders/charge-order.test.ts",
        note: "paid with the orders rewrite",
      },
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "debt",
        symptom: { ruleSet: TOOL_RULE_SET, name: "text-past-its-reader" },
        reach: WHOLE_SYMPTOM,
        file: "src/orders/charge-order.test.ts",
        note: "paid with the orders rewrite",
        holding: { held: "stated" },
      },
    });
  });

  it.each([
    {
      symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
      filePath: "hone-records/debt/claimed-type.json",
    },
    {
      symptom: { ruleSet: TOOL_RULE_SET, name: "text-past-its-reader" },
      filePath: "hone-records/debt/text-past-its-reader.json",
    },
    {
      symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" },
      filePath: "hone-records/debt/branch-in-a-test.json",
    },
    {
      symptom: { ruleSet: TOOL_RULE_SET, name: "double-with-a-body" },
      filePath: "hone-records/debt/double-with-a-body.json",
    },
  ] as const)(
    "accepts debt on $symptom.name, since every symptom accepts debt",
    ({ symptom, filePath }) => {
      const file = createRepoPath(filePath);
      assert(file.outcome === "ok");
      const recordsFolder = createRepoPath(RECORDS_FOLDER);
      assert(recordsFolder.outcome === "ok");
      const doubleWithABody: Symptom = {
        ruleSet: TOOL_RULE_SET,
        name: "double-with-a-body",
        title: "Double with a body",
        seen: "A fake.",
        mayIndicate: [
          {
            case: STATES_WHAT_THE_UNIT_GIVES_BACK,
            points: [{ kind: "rule", rule: WRITTEN_OUT_ANSWERS }],
          },
        ],
        breachUsuallySits: "in the test",
        recipes: [STUB_WITH_VIFN],
        correctUses: [],
      };
      const catalogue = {
        ...NO_ITEMS,
        symptoms: [CLAIMED_TYPE, TEXT_PAST_ITS_READER, BRANCH_IN_A_TEST, doubleWithABody],
      };
      const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

      const record = createRecord({
        content,
        recordsFolder: recordsFolder.value,
        namedBans: [],
        base: UNMEASURED,
        file: file.value,
        filedUnder: { kind: "debt", ruleSet: TOOL_RULE_SET },
        entry: { answers: symptom.name, file: "src/held.ts" },
      });

      expect(record).toEqual({
        outcome: "ok",
        value: {
          kind: "debt",
          symptom,
          reach: WHOLE_SYMPTOM,
          file: "src/held.ts",
          holding: { held: "stated" },
        },
      });
    },
  );

  it("refuses debt on a symptom the catalogue does not hold", () => {
    const file = createRepoPath("hone-records/debt/unheard-of.json");
    assert(file.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: file.value,
      filedUnder: { kind: "debt", ruleSet: TOOL_RULE_SET },
      entry: { answers: "unheard-of", file: "src/held.ts" },
    });

    expect(record).toEqual({
      outcome: "failed",
      error: [{ kind: "unknown-symptom", symptom: "unheard-of" }],
    });
  });

  it("refuses debt filed under another symptom's file, naming the file it belongs in", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: debtFile.value,
      filedUnder: { kind: "debt", ruleSet: TOOL_RULE_SET },
      entry: { answers: "claimed-type", file: "src/held.ts" },
    });

    expect(record).toEqual({
      outcome: "failed",
      error: [{ kind: "misplaced", belongsIn: "hone-records/debt/claimed-type.json" }],
    });
  });

  it("refuses debt that names no site, with the form's faults as values", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS } }],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: debtFile.value,
      filedUnder: { kind: "debt", ruleSet: TOOL_RULE_SET },
      entry: { answers: "text-past-its-reader" },
    });

    expect(record).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "form-refused",
          faults: [{ kind: "field-refused", path: ["file"], refusal: { kind: "missing" } }],
        },
      ],
    });
  });
});

describe("createRecord, authorised locations", () => {
  it("reads the plan's authorised location, resolving its case and the rule that case owes", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const catalogue = {
      ...NO_ITEMS,
      symptoms: [CLAIMED_TYPE],
      checks: [CAST_CHECK],
      cases: [GIVES_A_VALUE_ITS_TYPE],
    };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: authorisedFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: STATED_AUTHORISED_LOCATION,
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "authorised-location",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: {
          reaches: "one-check",
          check: {
            name: "cast-expressions",
            symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
          },
        },
        file: "src/adapters/stripe-webhook.ts",
        holding: {
          binding: {},
          held: "stated",
          owing: {
            matches: "the-catalogue",
            case: { ruleSet: "hone", name: "gives-a-value-its-type" },
            owes: { kind: "rule", ruleSet: "hone", name: "declared-not-asserted" },
          },
          whyChain: WHY_CHAIN,
        },
      },
    });
  });

  it("refuses a stated authorised location on a symptom the catalogue gives no authorised-location correct use", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const branchInATestFile = createRepoPath(
      "hone-records/authorised-locations/branch-in-a-test.json",
    );
    assert(branchInATestFile.outcome === "ok");
    const catalogue = { ...NO_ITEMS, symptoms: [BRANCH_IN_A_TEST], checks: [TEST_BODY_CHECK] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: branchInATestFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: {
        ...STATED_AUTHORISED_LOCATION,
        answers: "branch-in-a-test#test-body",
        case: "states-what-the-unit-gives-back-for-one-case-or-several",
        owes: "straight-through-tests",
      },
    });

    expect(record).toEqual({
      outcome: "failed",
      error: [{ kind: "no-authorised-correct-use", symptom: "branch-in-a-test" }],
    });
  });

  it("reads a carried authorised location on a symptom the catalogue gives no authorised-location correct use as bound to its check and file", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const branchInATestFile = createRepoPath(
      "hone-records/authorised-locations/branch-in-a-test.json",
    );
    assert(branchInATestFile.outcome === "ok");
    const catalogue = { ...NO_ITEMS, symptoms: [BRANCH_IN_A_TEST], checks: [TEST_BODY_CHECK] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const resolved = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: branchInATestFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: { ...CARRIED_AUTHORISED_LOCATION, answers: "branch-in-a-test#test-body" },
    });

    expect(resolved).toEqual({
      outcome: "ok",
      value: {
        kind: "authorised-location",
        symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" },
        reach: {
          reaches: "one-check",
          check: {
            name: "test-body",
            symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" },
          },
        },
        file: "src/adapters/stripe-webhook.ts",
        holding: {
          binding: {},
          held: "carried",
          entry: CARRIED_ENTRY,
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
    });
  });

  it.each<HeldEntryRow>([
    { held: "stated", entry: { ...STATED_AUTHORISED_LOCATION, answers: "claimed-type" } },
    { held: "carried", entry: { ...CARRIED_AUTHORISED_LOCATION, answers: "claimed-type" } },
  ])(
    "refuses an authorised location that names its symptom and no check, as a $held record",
    ({ entry }) => {
      const recordsFolder = createRepoPath(RECORDS_FOLDER);
      assert(recordsFolder.outcome === "ok");
      const authorisedFile = createRepoPath(AUTHORISED_FILE);
      assert(authorisedFile.outcome === "ok");
      const content = createRuleContent({
        catalogues: [
          { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
        ],
      });

      const resolved = createRecord({
        content,
        recordsFolder: recordsFolder.value,
        namedBans: [],
        base: UNMEASURED,
        file: authorisedFile.value,
        filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
        entry,
      });

      expect(resolved).toEqual({
        outcome: "failed",
        error: [{ kind: "no-check-named", symptom: "claimed-type" }],
      });
    },
  );

  it("refuses an authorised location naming an outside party on a symptom that binds none", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const resolved = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: authorisedFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: { ...STATED_AUTHORISED_LOCATION, outsideParty: "zod" },
    });

    expect(resolved).toEqual({
      outcome: "failed",
      error: [{ kind: "specific-not-bound", symptom: "claimed-type", specific: "outside-party" }],
    });
  });

  it("reads the target type an authorised location names on a symptom that binds it, at a check that reports it", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const claimedType: Symptom = {
      ...CLAIMED_TYPE,
      correctUses: [
        {
          situation: "an outside contract forces the type",
          kind: AUTHORISED_LOCATION_KIND,
          binds: ["target-type"],
        },
      ],
    };
    const castCheck: Check = {
      ...CAST_CHECK,
      findingSpecifics: ["target-type"],
    };
    const cases = [GIVES_A_VALUE_ITS_TYPE];
    const catalogue = { ...NO_ITEMS, symptoms: [claimedType], checks: [castCheck], cases };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const resolved = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: authorisedFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: { ...STATED_AUTHORISED_LOCATION, targetType: "ReadonlyArray<RowShape>" },
    });

    expect(resolved).toEqual({
      outcome: "ok",
      value: {
        kind: "authorised-location",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: {
          reaches: "one-check",
          check: {
            name: "cast-expressions",
            symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
          },
        },
        file: "src/adapters/stripe-webhook.ts",
        holding: {
          binding: { "target-type": "ReadonlyArray<RowShape>" },
          held: "stated",
          owing: {
            matches: "the-catalogue",
            case: { ruleSet: "hone", name: "gives-a-value-its-type" },
            owes: { kind: "rule", ruleSet: "hone", name: "declared-not-asserted" },
          },
          whyChain: WHY_CHAIN,
        },
      },
    });
  });

  it("reads the flagged names an authorised location states on a symptom that binds it, at a check that reports it", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const claimedType: Symptom = {
      ...CLAIMED_TYPE,
      correctUses: [
        {
          situation: "an outside contract forces the type",
          kind: AUTHORISED_LOCATION_KIND,
          binds: ["flagged-name"],
        },
      ],
    };
    const castCheck: Check = {
      ...CAST_CHECK,
      findingSpecifics: ["flagged-name"],
    };
    const cases = [GIVES_A_VALUE_ITS_TYPE];
    const catalogue = { ...NO_ITEMS, symptoms: [claimedType], checks: [castCheck], cases };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const resolved = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: authorisedFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: { ...STATED_AUTHORISED_LOCATION, flaggedNames: ["GIT_DIR", "PATH"] },
    });

    expect(resolved).toEqual({
      outcome: "ok",
      value: {
        kind: "authorised-location",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: {
          reaches: "one-check",
          check: {
            name: "cast-expressions",
            symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
          },
        },
        file: "src/adapters/stripe-webhook.ts",
        holding: {
          binding: { "flagged-name": ["GIT_DIR", "PATH"] },
          held: "stated",
          owing: {
            matches: "the-catalogue",
            case: { ruleSet: "hone", name: "gives-a-value-its-type" },
            owes: { kind: "rule", ruleSet: "hone", name: "declared-not-asserted" },
          },
          whyChain: WHY_CHAIN,
        },
      },
    });
  });

  it("reads the pattern an authorised location states on a symptom that binds it, at a check that reports it", () => {
    const paths = { recordsFolder: RECORDS_FOLDER, authorisedFile: AUTHORISED_FILE };
    assert(areRepoPaths(paths));
    const { recordsFolder, authorisedFile } = paths;
    const claimedType: Symptom = {
      ...CLAIMED_TYPE,
      correctUses: [
        {
          situation: "an outside contract forces the type",
          kind: AUTHORISED_LOCATION_KIND,
          binds: ["pattern"],
        },
      ],
    };
    const castCheck: Check = {
      ...CAST_CHECK,
      findingSpecifics: ["pattern"],
    };
    const cases = [GIVES_A_VALUE_ITS_TYPE];
    const catalogue = { ...NO_ITEMS, symptoms: [claimedType], checks: [castCheck], cases };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const resolved = createRecord({
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
      file: authorisedFile,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: { ...STATED_AUTHORISED_LOCATION, pattern: "/^\\d+$/u" },
    });

    expect(resolved).toEqual({
      outcome: "ok",
      value: {
        kind: "authorised-location",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: {
          reaches: "one-check",
          check: {
            name: "cast-expressions",
            symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
          },
        },
        file: "src/adapters/stripe-webhook.ts",
        holding: {
          binding: { pattern: "/^\\d+$/u" },
          held: "stated",
          owing: {
            matches: "the-catalogue",
            case: { ruleSet: "hone", name: "gives-a-value-its-type" },
            owes: { kind: "rule", ruleSet: "hone", name: "declared-not-asserted" },
          },
          whyChain: WHY_CHAIN,
        },
      },
    });
  });

  it("reads the config an authorised location states its finding referenced from, on a symptom that binds it, at a check that reports it", () => {
    const paths = { recordsFolder: RECORDS_FOLDER, authorisedFile: AUTHORISED_FILE };
    assert(areRepoPaths(paths));
    const { recordsFolder, authorisedFile } = paths;
    const claimedType: Symptom = {
      ...CLAIMED_TYPE,
      correctUses: [
        {
          situation: "an outside contract forces the type",
          kind: AUTHORISED_LOCATION_KIND,
          binds: ["referenced-from"],
        },
      ],
    };
    const castCheck: Check = {
      ...CAST_CHECK,
      findingSpecifics: ["referenced-from"],
    };
    const cases = [GIVES_A_VALUE_ITS_TYPE];
    const catalogue = { ...NO_ITEMS, symptoms: [claimedType], checks: [castCheck], cases };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const resolved = createRecord({
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
      file: authorisedFile,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: { ...STATED_AUTHORISED_LOCATION, referencedFrom: "packages/web/tsconfig.json" },
    });

    expect(resolved).toEqual({
      outcome: "ok",
      value: {
        kind: "authorised-location",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: {
          reaches: "one-check",
          check: {
            name: "cast-expressions",
            symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
          },
        },
        file: "src/adapters/stripe-webhook.ts",
        holding: {
          binding: { "referenced-from": "packages/web/tsconfig.json" },
          held: "stated",
          owing: {
            matches: "the-catalogue",
            case: { ruleSet: "hone", name: "gives-a-value-its-type" },
            owes: { kind: "rule", ruleSet: "hone", name: "declared-not-asserted" },
          },
          whyChain: WHY_CHAIN,
        },
      },
    });
  });

  it("refuses an authorised location whose flaggedNames list is empty", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS } }],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: authorisedFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: { ...STATED_AUTHORISED_LOCATION, flaggedNames: [] },
    });

    expect(record).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "form-refused",
          faults: [
            { kind: "field-refused", path: ["flaggedNames", 0], refusal: { kind: "missing" } },
          ],
        },
      ],
    });
  });

  it("refuses a target type an authorised location names at a check whose findings do not report it", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const claimedType: Symptom = {
      ...CLAIMED_TYPE,
      correctUses: [
        {
          situation: "an outside contract forces the type",
          kind: AUTHORISED_LOCATION_KIND,
          binds: ["target-type"],
        },
      ],
    };
    const catalogue = {
      ...NO_ITEMS,
      symptoms: [claimedType],
      checks: [CAST_CHECK],
      cases: [GIVES_A_VALUE_ITS_TYPE],
    };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const resolved = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: authorisedFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: { ...STATED_AUTHORISED_LOCATION, targetType: "RowShape" },
    });

    expect(resolved).toEqual({
      outcome: "failed",
      error: [
        { kind: "specific-not-reported", check: "cast-expressions", specific: "target-type" },
      ],
    });
  });

  it("accepts an authorised location naming a case the catalogue does not hold, noting the case for the report", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const catalogue = {
      ...NO_ITEMS,
      symptoms: [CLAIMED_TYPE],
      checks: [CAST_CHECK],
      cases: [GIVES_A_VALUE_ITS_TYPE],
    };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: authorisedFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: { ...STATED_AUTHORISED_LOCATION, case: "needs-it-here" },
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "authorised-location",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: {
          reaches: "one-check",
          check: {
            name: "cast-expressions",
            symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
          },
        },
        file: "src/adapters/stripe-webhook.ts",
        holding: {
          binding: {},
          held: "stated",
          owing: {
            matches: "not-the-catalogue",
            note: { kind: "unknown-case", case: "needs-it-here", owes: "declared-not-asserted" },
          },
          whyChain: WHY_CHAIN,
        },
      },
    });
  });

  it("accepts an authorised location whose owes is not a rule or principle its case owes, noting the owes for the report", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const catalogue = {
      ...NO_ITEMS,
      symptoms: [CLAIMED_TYPE],
      checks: [CAST_CHECK],
      cases: [GIVES_A_VALUE_ITS_TYPE],
    };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: authorisedFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: { ...STATED_AUTHORISED_LOCATION, owes: "written-out-answers" },
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "authorised-location",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: {
          reaches: "one-check",
          check: {
            name: "cast-expressions",
            symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
          },
        },
        file: "src/adapters/stripe-webhook.ts",
        holding: {
          binding: {},
          held: "stated",
          owing: {
            matches: "not-the-catalogue",
            note: {
              kind: "owes-not-owed",
              case: { ruleSet: "hone", name: "gives-a-value-its-type" },
              owes: "written-out-answers",
            },
          },
          whyChain: WHY_CHAIN,
        },
      },
    });
  });

  it.each([
    {
      written: { case: "No Such Case" },
      note: { kind: "unknown-case", case: "No Such Case", owes: "declared-not-asserted" },
    },
    {
      written: { owes: "Declared, not asserted" },
      note: {
        kind: "owes-not-owed",
        case: { ruleSet: "hone", name: "gives-a-value-its-type" },
        owes: "Declared, not asserted",
      },
    },
  ])(
    "accepts an authorised location whose case or owes is spelt $written, noting it however it is spelt",
    ({ written, note }) => {
      const recordsFolder = createRepoPath(RECORDS_FOLDER);
      assert(recordsFolder.outcome === "ok");
      const authorisedFile = createRepoPath(AUTHORISED_FILE);
      assert(authorisedFile.outcome === "ok");
      const content = createRuleContent({
        catalogues: [
          {
            ruleSet: TOOL_RULE_SET,
            catalogue: {
              ...NO_ITEMS,
              symptoms: [CLAIMED_TYPE],
              checks: [CAST_CHECK],
              cases: [GIVES_A_VALUE_ITS_TYPE],
            },
          },
        ],
      });

      const record = createRecord({
        content,
        recordsFolder: recordsFolder.value,
        namedBans: [],
        base: UNMEASURED,
        file: authorisedFile.value,
        filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
        entry: { ...STATED_AUTHORISED_LOCATION, ...written },
      });

      expect(record).toEqual({
        outcome: "ok",
        value: {
          kind: "authorised-location",
          symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
          reach: {
            reaches: "one-check",
            check: {
              name: "cast-expressions",
              symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
            },
          },
          file: "src/adapters/stripe-webhook.ts",
          holding: {
            binding: {},
            held: "stated",
            owing: { matches: "not-the-catalogue", note },
            whyChain: WHY_CHAIN,
          },
        },
      });
    },
  );

  it("OPEN TABLE, hone#206: accepts Text past its reader at one test site owing Written-out answers, which its indication points at but its case does not owe, with the note", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const textPastItsReaderFile = createRepoPath(
      "hone-records/authorised-locations/text-past-its-reader.json",
    );
    assert(textPastItsReaderFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [
        {
          ruleSet: TOOL_RULE_SET,
          catalogue: {
            ...NO_ITEMS,
            symptoms: [TEXT_PAST_ITS_READER],
            cases: [STATES_WHAT_THE_UNIT_GIVES_BACK],
          },
        },
      ],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: textPastItsReaderFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: {
        ...STATED_AUTHORISED_LOCATION,
        answers: "text-past-its-reader#json-parse",
        file: "src/orders/charge-order.test.ts",
        case: "states-what-the-unit-gives-back-for-one-case-or-several",
        owes: "written-out-answers",
      },
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "authorised-location",
        symptom: { ruleSet: TOOL_RULE_SET, name: "text-past-its-reader" },
        reach: { reaches: "unknown-check", check: "json-parse" },
        file: "src/orders/charge-order.test.ts",
        holding: {
          binding: {},
          held: "stated",
          owing: {
            matches: "not-the-catalogue",
            note: {
              kind: "owes-not-owed",
              case: {
                ruleSet: "hone",
                name: "states-what-the-unit-gives-back-for-one-case-or-several",
              },
              owes: "written-out-answers",
            },
          },
          whyChain: WHY_CHAIN,
        },
      },
    });
  });

  it("refuses an authorised location whose why-chain does not hold, with the chain's faults as values", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS } }],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: authorisedFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: {
        ...STATED_AUTHORISED_LOCATION,
        whyChain: { ...WHY_CHAIN, readback: "It is needed here." },
      },
    });

    expect(record).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "form-refused",
          faults: [
            { kind: "readback-without-therefore" },
            {
              kind: "readback-root-unnamed",
              root: [
                "json",
                "canonical",
                "serialisation",
                "octets",
                "wire",
                "shared",
                "form",
                "signature",
                "cover",
              ],
            },
            {
              kind: "readback-symptom-unnamed",
              symptom: ["stripe", "webhook", "cast", "parsed", "event"],
            },
          ],
        },
      ],
    });
  });

  it("refuses an authorised location for a wrong field and for its why-chain's faults together", () => {
    const paths = { recordsFolder: RECORDS_FOLDER, authorisedFile: AUTHORISED_FILE };
    assert(areRepoPaths(paths));
    const { recordsFolder, authorisedFile } = paths;
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS } }],
    });

    const record = createRecord({
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
      file: authorisedFile,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: {
        ...STATED_AUTHORISED_LOCATION,
        file: "../outside.ts",
        whyChain: {
          whys: WHY_CHAIN.whys,
          rootCause: WHY_CHAIN.rootCause,
          rootCheck: WHY_CHAIN.rootEvidence,
          readback: WHY_CHAIN.readback,
          owner: "",
        },
      },
    });

    expect(record).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "form-refused",
          faults: [
            {
              kind: "field-refused",
              path: ["file"],
              refusal: { kind: "text-misformed", form: "repo-path" },
            },
            {
              kind: "field-refused",
              path: ["whyChain", "rootCheck"],
              refusal: { kind: "key-renamed", to: "whyChain.rootEvidence" },
            },
            { kind: "root-evidence-missing" },
            { kind: "owner-missing" },
          ],
        },
      ],
    });
  });

  it("refuses an authorised location with no why-chain for that alone", () => {
    const paths = { recordsFolder: RECORDS_FOLDER, authorisedFile: AUTHORISED_FILE };
    assert(areRepoPaths(paths));
    const { recordsFolder, authorisedFile } = paths;
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS } }],
    });

    const record = createRecord({
      content,
      recordsFolder,
      namedBans: [],
      base: UNMEASURED,
      file: authorisedFile,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: { ...STATED_AUTHORISED_LOCATION, whyChain: "five whys" },
    });

    expect(record).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "form-refused",
          faults: [
            {
              kind: "field-refused",
              path: ["whyChain"],
              refusal: { kind: "wrong-type", type: "object" },
            },
          ],
        },
      ],
    });
  });
});

describe("createRecord, a record naming one check of its symptom", () => {
  const DEBT_ON_CLAIMED_TYPE_FILE = "hone-records/debt/claimed-type.json";

  it("reads a counted debt on <symptom>#<check> in its symptom's file", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtOnClaimedTypeFile = createRepoPath(DEBT_ON_CLAIMED_TYPE_FILE);
    assert(debtOnClaimedTypeFile.outcome === "ok");
    const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE], checks: [CAST_CHECK] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: debtOnClaimedTypeFile.value,
      filedUnder: { kind: "debt", ruleSet: TOOL_RULE_SET },
      entry: {
        answers: "claimed-type#cast-expressions",
        file: "src/adapters/stripe-webhook.ts",
        findings: 2,
      },
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "debt",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: {
          reaches: "one-check",
          check: {
            name: "cast-expressions",
            symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
          },
        },
        file: "src/adapters/stripe-webhook.ts",
        findings: 2,
        holding: { held: "stated" },
      },
    });
  });

  it("reads a counted debt on <symptom>#<check> carrying a held key an earlier Hone wrote, leaving held off the record", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtOnClaimedTypeFile = createRepoPath(DEBT_ON_CLAIMED_TYPE_FILE);
    assert(debtOnClaimedTypeFile.outcome === "ok");
    const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE], checks: [CAST_CHECK] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: debtOnClaimedTypeFile.value,
      filedUnder: { kind: "debt", ruleSet: TOOL_RULE_SET },
      entry: {
        answers: "claimed-type#cast-expressions",
        file: "src/adapters/stripe-webhook.ts",
        findings: 2,
        held: 1,
      },
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "debt",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: {
          reaches: "one-check",
          check: {
            name: "cast-expressions",
            symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
          },
        },
        file: "src/adapters/stripe-webhook.ts",
        findings: 2,
        holding: { held: "stated" },
      },
    });
  });

  it("reads an authorised location on <symptom>#<check> as reaching that check, filed in its symptom's file", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const catalogue = {
      ...NO_ITEMS,
      symptoms: [CLAIMED_TYPE],
      checks: [CAST_CHECK],
      cases: [GIVES_A_VALUE_ITS_TYPE],
    };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: authorisedFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: { ...STATED_AUTHORISED_LOCATION, answers: "claimed-type#cast-expressions" },
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "authorised-location",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: {
          reaches: "one-check",
          check: {
            name: "cast-expressions",
            symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
          },
        },
        file: "src/adapters/stripe-webhook.ts",
        holding: {
          binding: {},
          held: "stated",
          owing: {
            matches: "the-catalogue",
            case: { ruleSet: "hone", name: "gives-a-value-its-type" },
            owes: { kind: "rule", ruleSet: "hone", name: "declared-not-asserted" },
          },
          whyChain: WHY_CHAIN,
        },
      },
    });
  });

  it("reads a carried authorised location on <symptom>#<check> as reaching that check", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE], checks: [CAST_CHECK] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: authorisedFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: { ...CARRIED_AUTHORISED_LOCATION, answers: "claimed-type#cast-expressions" },
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "authorised-location",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: {
          reaches: "one-check",
          check: {
            name: "cast-expressions",
            symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
          },
        },
        file: "src/adapters/stripe-webhook.ts",
        holding: {
          binding: {},
          held: "carried",
          entry: CARRIED_ENTRY,
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
    });
  });

  it.each([
    {
      name: "a check the catalogue does not hold",
      answers: "claimed-type#non-null-assertions",
      check: "non-null-assertions",
    },
    { name: "another symptom's check", answers: "claimed-type#test-body", check: "test-body" },
  ])("refuses debt naming $name for its symptom", ({ answers, check }) => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtOnClaimedTypeFile = createRepoPath(DEBT_ON_CLAIMED_TYPE_FILE);
    assert(debtOnClaimedTypeFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [
        {
          ruleSet: TOOL_RULE_SET,
          catalogue: {
            ...NO_ITEMS,
            symptoms: [CLAIMED_TYPE],
            checks: [CAST_CHECK, TEST_BODY_CHECK],
          },
        },
      ],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: debtOnClaimedTypeFile.value,
      filedUnder: { kind: "debt", ruleSet: TOOL_RULE_SET },
      entry: { answers, file: "src/adapters/stripe-webhook.ts" },
    });

    expect(record).toEqual({
      outcome: "failed",
      error: [{ kind: "unknown-check", symptom: "claimed-type", check }],
    });
  });

  it("accepts an authorised location naming a check its symptom does not have, reaching that unknown check and no other", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const catalogue = {
      ...NO_ITEMS,
      symptoms: [CLAIMED_TYPE],
      checks: [CAST_CHECK],
      cases: [GIVES_A_VALUE_ITS_TYPE],
    };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: authorisedFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: { ...STATED_AUTHORISED_LOCATION, answers: "claimed-type#non-null-assertions" },
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "authorised-location",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: { reaches: "unknown-check", check: "non-null-assertions" },
        file: "src/adapters/stripe-webhook.ts",
        holding: {
          binding: {},
          held: "stated",
          owing: {
            matches: "the-catalogue",
            case: { ruleSet: "hone", name: "gives-a-value-its-type" },
            owes: { kind: "rule", ruleSet: "hone", name: "declared-not-asserted" },
          },
          whyChain: WHY_CHAIN,
        },
      },
    });
  });

  it("accepts a carried authorised location naming another symptom's check, reaching that unknown check and no other", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE], checks: [TEST_BODY_CHECK] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: authorisedFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: { ...CARRIED_AUTHORISED_LOCATION, answers: "claimed-type#test-body" },
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "authorised-location",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: { reaches: "unknown-check", check: "test-body" },
        file: "src/adapters/stripe-webhook.ts",
        holding: {
          binding: {},
          held: "carried",
          entry: CARRIED_ENTRY,
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
    });
  });

  it("refuses debt naming a check filed in another symptom's file, naming its symptom's file", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: debtFile.value,
      filedUnder: { kind: "debt", ruleSet: TOOL_RULE_SET },
      entry: { answers: "claimed-type#cast-expressions", file: "src/adapters/stripe-webhook.ts" },
    });

    expect(record).toEqual({
      outcome: "failed",
      error: [{ kind: "misplaced", belongsIn: "hone-records/debt/claimed-type.json" }],
    });
  });

  it("refuses debt naming a check of a symptom the catalogue does not hold by its symptom alone", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const unheardOfFile = createRepoPath("hone-records/debt/unheard-of.json");
    assert(unheardOfFile.outcome === "ok");
    const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE], checks: [CAST_CHECK] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: unheardOfFile.value,
      filedUnder: { kind: "debt", ruleSet: TOOL_RULE_SET },
      entry: { answers: "unheard-of#cast-expressions", file: "src/held.ts" },
    });

    expect(record).toEqual({
      outcome: "failed",
      error: [{ kind: "unknown-symptom", symptom: "unheard-of" }],
    });
  });
});

describe("createOwing", () => {
  it("finds a rule the case owes", () => {
    const catalogue = { ...NO_ITEMS, cases: [GIVES_A_VALUE_ITS_TYPE] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const owed = createOwing({
      content,
      case: "gives-a-value-its-type",
      owes: "declared-not-asserted",
    });

    expect(owed).toEqual({
      matches: "the-catalogue",
      case: { ruleSet: "hone", name: "gives-a-value-its-type" },
      owes: { kind: "rule", ruleSet: "hone", name: "declared-not-asserted" },
    });
  });

  it("finds a principle the case owes", () => {
    const catalogue = { ...NO_ITEMS, cases: [GIVES_A_VALUE_ITS_TYPE] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const owed = createOwing({
      content,
      case: "gives-a-value-its-type",
      owes: "the-type-checker-proves-it",
    });

    expect(owed).toEqual({
      matches: "the-catalogue",
      case: { ruleSet: "hone", name: "gives-a-value-its-type" },
      owes: { kind: "principle", ruleSet: "hone", name: "the-type-checker-proves-it" },
    });
  });

  it("notes a rule that a symptom's indication points at but the case does not owe", () => {
    const catalogue = { ...NO_ITEMS, cases: [STATES_WHAT_THE_UNIT_GIVES_BACK] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const owed = createOwing({
      content,
      case: "states-what-the-unit-gives-back-for-one-case-or-several",
      owes: "written-out-answers",
    });

    expect(owed).toEqual({
      matches: "not-the-catalogue",
      note: {
        kind: "owes-not-owed",
        case: { ruleSet: "hone", name: "states-what-the-unit-gives-back-for-one-case-or-several" },
        owes: "written-out-answers",
      },
    });
  });

  it("notes a case the catalogue does not hold", () => {
    const catalogue = { ...NO_ITEMS, cases: [GIVES_A_VALUE_ITS_TYPE] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const owed = createOwing({ content, case: "needs-it-here", owes: "declared-not-asserted" });

    expect(owed).toEqual({
      matches: "not-the-catalogue",
      note: { kind: "unknown-case", case: "needs-it-here", owes: "declared-not-asserted" },
    });
  });

  it("names a team's case and the rule it owes by the team's own rule set", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const teamRule: Rule = { ...DECLARED_NOT_ASSERTED, ruleSet: { name: acme.value } };
    const teamCase: Case = {
      ...GIVES_A_VALUE_ITS_TYPE,
      ruleSet: { name: acme.value },
      owes: [{ kind: "rule", rule: teamRule }],
    };
    const catalogue = { ...NO_ITEMS, cases: [teamCase] };
    const content = createRuleContent({
      catalogues: [{ ruleSet: { name: acme.value }, catalogue }],
    });

    const owed = createOwing({
      content,
      case: "gives-a-value-its-type",
      owes: "declared-not-asserted",
    });

    expect(owed).toEqual({
      matches: "the-catalogue",
      case: { ruleSet: { name: acme.value }, name: "gives-a-value-its-type" },
      owes: { kind: "rule", ruleSet: { name: acme.value }, name: "declared-not-asserted" },
    });
  });

  it("notes a team's case that does not owe the named point by the team's own rule set", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const teamCase: Case = {
      ...STATES_WHAT_THE_UNIT_GIVES_BACK,
      ruleSet: { name: acme.value },
    };
    const catalogue = { ...NO_ITEMS, cases: [teamCase] };
    const content = createRuleContent({
      catalogues: [{ ruleSet: { name: acme.value }, catalogue }],
    });

    const owed = createOwing({
      content,
      case: "states-what-the-unit-gives-back-for-one-case-or-several",
      owes: "written-out-answers",
    });

    expect(owed).toEqual({
      matches: "not-the-catalogue",
      note: {
        kind: "owes-not-owed",
        case: {
          ruleSet: { name: acme.value },
          name: "states-what-the-unit-gives-back-for-one-case-or-several",
        },
        owes: "written-out-answers",
      },
    });
  });
});

describe("createRecord, carried records", () => {
  it("lists a carried authorised location with what it lacks, unjudged when the base revision is not measured", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE], checks: [CAST_CHECK] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: authorisedFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: CARRIED_AUTHORISED_LOCATION,
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "authorised-location",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: {
          reaches: "one-check",
          check: {
            name: "cast-expressions",
            symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
          },
        },
        file: "src/adapters/stripe-webhook.ts",
        holding: {
          binding: {},
          held: "carried",
          entry: CARRIED_ENTRY,
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
    });
  });

  it("holds a carried record established when the base revision holds it word for word", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE], checks: [CAST_CHECK] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: {
        measured: "yes",
        entriesByFile: new Map([[authorisedFile.value, [CARRIED_AUTHORISED_LOCATION]]]),
        unmapped: [],
      },
      file: authorisedFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: CARRIED_AUTHORISED_LOCATION,
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "authorised-location",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: {
          reaches: "one-check",
          check: {
            name: "cast-expressions",
            symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
          },
        },
        file: "src/adapters/stripe-webhook.ts",
        holding: {
          binding: {},
          held: "carried",
          entry: CARRIED_ENTRY,
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "established" },
        },
      },
    });
  });

  it("refuses a carried record whose words changed since the base revision", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE], checks: [CAST_CHECK] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: {
        measured: "yes",
        entriesByFile: new Map([[authorisedFile.value, [CARRIED_AUTHORISED_LOCATION]]]),
        unmapped: [],
      },
      file: authorisedFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: {
        ...CARRIED_AUTHORISED_LOCATION,
        carried: { ...CARRIED_ENTRY, reason: "Reworded." },
      },
    });

    expect(record).toEqual({ outcome: "failed", error: [{ kind: "carried-changed-since-base" }] });
  });

  it("leaves a carried authorised location unjudged when the entry it carries is one the base could not map", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const catalogue = { ...NO_ITEMS, symptoms: [CLAIMED_TYPE], checks: [CAST_CHECK] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: { measured: "yes", entriesByFile: new Map(), unmapped: [CARRIED_ENTRY] },
      file: authorisedFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: CARRIED_AUTHORISED_LOCATION,
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "authorised-location",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: {
          reaches: "one-check",
          check: {
            name: "cast-expressions",
            symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
          },
        },
        file: "src/adapters/stripe-webhook.ts",
        holding: {
          binding: {},
          held: "carried",
          entry: CARRIED_ENTRY,
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "unjudged", cause: "base-entry-unmapped" },
        },
      },
    });
  });

  it("leaves a carried debt record unjudged when the entry it carries is one the base could not map", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const entry = {
      kind: "file-carve-out",
      clause: "CD-27#test-body-logic",
      file: "src/orders/charge-order.test.ts",
      provenance: { kind: "inherited-debt", source: "legacy.json", decision: "#3" },
    };
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [TEXT_PAST_ITS_READER] } },
      ],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: { measured: "yes", entriesByFile: new Map(), unmapped: [entry] },
      file: debtFile.value,
      filedUnder: { kind: "debt", ruleSet: TOOL_RULE_SET },
      entry: {
        answers: "text-past-its-reader",
        file: "src/orders/charge-order.test.ts",
        carried: entry,
      },
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "debt",
        symptom: { ruleSet: TOOL_RULE_SET, name: "text-past-its-reader" },
        reach: WHOLE_SYMPTOM,
        file: "src/orders/charge-order.test.ts",
        holding: {
          held: "carried",
          entry,
          lacks: [],
          standing: { judgement: "unjudged", cause: "base-entry-unmapped" },
        },
      },
    });
  });

  it("reads counted carried debt and preserves its unchanged provenance", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const entry = {
      kind: "file-carve-out",
      clause: "CD-27#test-body-logic",
      file: "src/orders/charge-order.test.ts",
      provenance: { kind: "inherited-debt", source: "legacy.json", decision: "#3" },
    };

    const carriedDebt = {
      answers: "text-past-its-reader",
      file: "src/orders/charge-order.test.ts",
      carried: entry,
    };
    const base: CarriedBase = {
      measured: "yes",
      entriesByFile: new Map([[debtFile.value, [carriedDebt]]]),
      unmapped: [],
    };
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [TEXT_PAST_ITS_READER] } },
      ],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base,
      file: debtFile.value,
      filedUnder: { kind: "debt", ruleSet: TOOL_RULE_SET },
      entry: { ...carriedDebt, findings: 2 },
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "debt",
        symptom: { ruleSet: TOOL_RULE_SET, name: "text-past-its-reader" },
        reach: WHOLE_SYMPTOM,
        file: "src/orders/charge-order.test.ts",
        findings: 2,
        holding: {
          held: "carried",
          entry,
          lacks: [],
          standing: { judgement: "established" },
        },
      },
    });
  });
});

describe("createRecord, an authorised location's outside party", () => {
  const OUTSIDE_IMPORT_SYMPTOM: Symptom = {
    ruleSet: TOOL_RULE_SET,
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
    symptom: { ruleSet: TOOL_RULE_SET, name: "outside-import-past-a-boundary" },
    page: "outside-import-past-a-boundary/import-or-require.md",
    engines: [],
    forms: [],
    findingSpecifics: ["outside-party"],
  };

  it.each<BoundPartyRow>([
    { outsideParty: "zod", party: { kind: "package", dependency: "zod" } },
    { outsideParty: "@scope/pkg", party: { kind: "package", dependency: "@scope/pkg" } },
    { outsideParty: "node:fs", party: { kind: "scheme-module", specifier: "node:fs" } },
  ])("reads a stated record bound to $outsideParty", ({ outsideParty, party }) => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const outsideImportPastABoundaryFile = createRepoPath(
      "hone-records/authorised-locations/outside-import-past-a-boundary.json",
    );
    assert(outsideImportPastABoundaryFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [
        {
          ruleSet: TOOL_RULE_SET,
          catalogue: {
            ...NO_ITEMS,
            symptoms: [OUTSIDE_IMPORT_SYMPTOM],
            checks: [OUTSIDE_IMPORT_CHECK],
            cases: [GIVES_A_VALUE_ITS_TYPE],
          },
        },
      ],
    });
    const request: Parameters<typeof createRecord>[0] = {
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: outsideImportPastABoundaryFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: {
        ...STATED_AUTHORISED_LOCATION,
        answers: "outside-import-past-a-boundary#import-or-require",
        outsideParty,
      },
    };

    const location = createRecord(request);

    expect(location).toEqual({
      outcome: "ok",
      value: {
        kind: "authorised-location",
        symptom: { ruleSet: TOOL_RULE_SET, name: "outside-import-past-a-boundary" },
        reach: {
          reaches: "one-check",
          check: {
            name: "import-or-require",
            symptom: { ruleSet: TOOL_RULE_SET, name: "outside-import-past-a-boundary" },
          },
        },
        file: "src/adapters/stripe-webhook.ts",
        holding: {
          binding: { "outside-party": party },
          held: "stated",
          owing: {
            matches: "the-catalogue",
            case: { ruleSet: "hone", name: "gives-a-value-its-type" },
            owes: { kind: "rule", ruleSet: "hone", name: "declared-not-asserted" },
          },
          whyChain: WHY_CHAIN,
        },
      },
    });
  });

  it("reads a carried record bound to a whole scheme", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const outsideImportPastABoundaryFile = createRepoPath(
      "hone-records/authorised-locations/outside-import-past-a-boundary.json",
    );
    assert(outsideImportPastABoundaryFile.outcome === "ok");
    const catalogue = {
      ...NO_ITEMS,
      symptoms: [OUTSIDE_IMPORT_SYMPTOM],
      checks: [OUTSIDE_IMPORT_CHECK],
    };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });
    const request: Parameters<typeof createRecord>[0] = {
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: outsideImportPastABoundaryFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: {
        ...CARRIED_AUTHORISED_LOCATION,
        answers: "outside-import-past-a-boundary#import-or-require",
        outsideParty: "node:",
      },
    };

    const location = createRecord(request);

    expect(location).toEqual({
      outcome: "ok",
      value: {
        kind: "authorised-location",
        symptom: { ruleSet: TOOL_RULE_SET, name: "outside-import-past-a-boundary" },
        reach: {
          reaches: "one-check",
          check: {
            name: "import-or-require",
            symptom: { ruleSet: TOOL_RULE_SET, name: "outside-import-past-a-boundary" },
          },
        },
        file: "src/adapters/stripe-webhook.ts",
        holding: {
          binding: { "outside-party": { kind: "scheme", scheme: "node:" } },
          held: "carried",
          entry: CARRIED_ENTRY,
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
    });
  });

  it("refuses a stated record bound to a whole scheme", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const outsideImportPastABoundaryFile = createRepoPath(
      "hone-records/authorised-locations/outside-import-past-a-boundary.json",
    );
    assert(outsideImportPastABoundaryFile.outcome === "ok");
    const outsideImportPastABoundary: Symptom = {
      ruleSet: TOOL_RULE_SET,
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
    const importCheck: Check = {
      name: "import-or-require",
      symptom: { ruleSet: TOOL_RULE_SET, name: "outside-import-past-a-boundary" },
      page: "outside-import-past-a-boundary/import-or-require.md",
      engines: [],
      forms: [],
      findingSpecifics: ["outside-party"],
    };
    const catalogue = {
      ...NO_ITEMS,
      symptoms: [outsideImportPastABoundary],
      checks: [importCheck],
    };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: outsideImportPastABoundaryFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: {
        ...STATED_AUTHORISED_LOCATION,
        answers: "outside-import-past-a-boundary#import-or-require",
        outsideParty: "node:",
      },
    });

    expect(record).toEqual({
      outcome: "failed",
      error: [{ kind: "scheme-party-stated", outsideParty: "node:" }],
    });
  });

  it("refuses an outside party that is no package, module or scheme", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const outsideImportPastABoundaryFile = createRepoPath(
      "hone-records/authorised-locations/outside-import-past-a-boundary.json",
    );
    assert(outsideImportPastABoundaryFile.outcome === "ok");
    const catalogue = {
      ...NO_ITEMS,
      symptoms: [OUTSIDE_IMPORT_SYMPTOM],
      checks: [OUTSIDE_IMPORT_CHECK],
    };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: outsideImportPastABoundaryFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: {
        ...STATED_AUTHORISED_LOCATION,
        answers: "outside-import-past-a-boundary#import-or-require",
        outsideParty: "Not A Package",
      },
    });

    expect(record).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "form-refused",
          faults: [
            {
              kind: "field-refused",
              path: ["outsideParty"],
              refusal: { kind: "text-misformed", form: "outside-party" },
            },
          ],
        },
      ],
    });
  });

  const NAMING_SYMPTOM: Symptom = {
    ruleSet: TOOL_RULE_SET,
    name: "name-off-its-casing",
    title: "Name off its casing",
    seen: "A name in another casing.",
    mayIndicate: [],
    breachUsuallySits: "in the unit",
    recipes: [],
    correctUses: [
      {
        situation: "an outside contract names it",
        kind: AUTHORISED_LOCATION_KIND,
        binds: [],
      },
    ],
  };
  const NAMING_CHECK: Check = {
    name: "naming-convention",
    symptom: { ruleSet: TOOL_RULE_SET, name: "name-off-its-casing" },
    page: "name-off-its-casing/naming-convention.md",
    engines: [],
    forms: [],
    findingSpecifics: [],
  };

  it("reads Hone's own record on git-port.test.ts as bound to its check and file", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const nameOffItsCasingFile = createRepoPath(
      "hone-records/authorised-locations/name-off-its-casing.json",
    );
    assert(nameOffItsCasingFile.outcome === "ok");
    const catalogue = {
      ...NO_ITEMS,
      symptoms: [NAMING_SYMPTOM],
      checks: [NAMING_CHECK],
      cases: [GIVES_A_VALUE_ITS_TYPE],
    };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });
    const request: Parameters<typeof createRecord>[0] = {
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: nameOffItsCasingFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: {
        answers: "name-off-its-casing#naming-convention",
        file: "src/infrastructure/git/git-port.test.ts",
        case: "gives-a-value-its-type",
        owes: "declared-not-asserted",
        whyChain: WHY_CHAIN,
      },
    };

    const location = createRecord(request);

    expect(location).toEqual({
      outcome: "ok",
      value: {
        kind: "authorised-location",
        symptom: { ruleSet: TOOL_RULE_SET, name: "name-off-its-casing" },
        reach: {
          reaches: "one-check",
          check: {
            name: "naming-convention",
            symptom: { ruleSet: TOOL_RULE_SET, name: "name-off-its-casing" },
          },
        },
        file: "src/infrastructure/git/git-port.test.ts",
        holding: {
          binding: {},
          held: "stated",
          owing: {
            matches: "the-catalogue",
            case: { ruleSet: "hone", name: "gives-a-value-its-type" },
            owes: { kind: "rule", ruleSet: "hone", name: "declared-not-asserted" },
          },
          whyChain: WHY_CHAIN,
        },
      },
    });
  });
});

describe("createRecord, a record's own text never stops the reader", () => {
  it.each([
    { answers: "/x" },
    { answers: "../claimed-type" },
    { answers: "claimed type" },
    { answers: "Claimed-Type" },
  ])("refuses debt whose address is written $answers as a form refusal", ({ answers }) => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS } }],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: debtFile.value,
      filedUnder: { kind: "debt", ruleSet: TOOL_RULE_SET },
      entry: { answers, file: "src/held.ts" },
    });

    expect(record).toEqual({
      outcome: "failed",
      error: [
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
    });
  });

  it("refuses a deviation whose recipe holds a line break as a form refusal", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const deviationsFile = createRepoPath(DEVIATIONS_FILE);
    assert(deviationsFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS } }],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: deviationsFile.value,
      filedUnder: { kind: "deviations", ruleSet: TOOL_RULE_SET },
      entry: { ...DEVIATION, recipe: "stub-with-vi-fn\n" },
    });

    expect(record).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "form-refused",
          faults: [
            {
              kind: "field-refused",
              path: ["recipe"],
              refusal: { kind: "text-misformed", form: "catalogue-name" },
            },
          ],
        },
      ],
    });
  });
});

describe("createRecord, deviations", () => {
  it("reads the plan's deviation, whose recipe reason is the catalogue's sentence exactly", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const deviationsFile = createRepoPath(DEVIATIONS_FILE);
    assert(deviationsFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, recipes: [STUB_WITH_VIFN] } },
      ],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: deviationsFile.value,
      filedUnder: { kind: "deviations", ruleSet: TOOL_RULE_SET },
      entry: DEVIATION,
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "deviation",
        recipe: { ruleSet: "hone", name: "stub-with-vi-fn" },
        file: "src/sync/replay.test.ts",
        reasonFails: "The replay is handed a stream whose answers depend on earlier calls.",
        evidence: "src/sync/replay.test.ts:40 calls next() four times.",
        ruleHolds: "Each answer is still written out in the fake's table.",
      },
    });
  });

  it("reads a team's deviation as from the team's recipe, not Hone's of the same name", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const stubWithViFnFile = createRepoPath("hone-records/acme/deviations/stub-with-vi-fn.json");
    assert(stubWithViFnFile.outcome === "ok");
    const teamRecipe: Recipe = { ...STUB_WITH_VIFN, ruleSet: { name: acme.value } };
    const catalogue = { ...NO_ITEMS, recipes: [STUB_WITH_VIFN, teamRecipe] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: stubWithViFnFile.value,
      filedUnder: { kind: "deviations", ruleSet: { name: acme.value } },
      entry: DEVIATION,
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "deviation",
        recipe: { ruleSet: { name: acme.value }, name: "stub-with-vi-fn" },
        file: "src/sync/replay.test.ts",
        reasonFails: "The replay is handed a stream whose answers depend on earlier calls.",
        evidence: "src/sync/replay.test.ts:40 calls next() four times.",
        ruleHolds: "Each answer is still written out in the fake's table.",
      },
    });
  });

  it("refuses a team's deviation from a recipe only Hone has", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const stubWithViFnFile = createRepoPath("hone-records/acme/deviations/stub-with-vi-fn.json");
    assert(stubWithViFnFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, recipes: [STUB_WITH_VIFN] } },
      ],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: stubWithViFnFile.value,
      filedUnder: { kind: "deviations", ruleSet: { name: acme.value } },
      entry: DEVIATION,
    });

    expect(record).toEqual({
      outcome: "failed",
      error: [{ kind: "unknown-recipe", recipe: "acme/stub-with-vi-fn" }],
    });
  });

  it("refuses a deviation whose recipe reason is not the catalogue's sentence", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const deviationsFile = createRepoPath(DEVIATIONS_FILE);
    assert(deviationsFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, recipes: [STUB_WITH_VIFN] } },
      ],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: deviationsFile.value,
      filedUnder: { kind: "deviations", ruleSet: TOOL_RULE_SET },
      entry: { ...DEVIATION, recipeReason: "Stubs are simpler." },
    });

    expect(record).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "recipe-reason-not-the-catalogues",
          recipe: { ruleSet: "hone", name: "stub-with-vi-fn" },
          recipeReason: "Stubs are simpler.",
          catalogueReason: "A stub states its answer, so the test reads what the unit is handed.",
        },
      ],
    });
  });

  it("refuses a deviation from a recipe the catalogue does not hold", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const handRolledFakesFile = createRepoPath("hone-records/deviations/hand-rolled-fakes.json");
    assert(handRolledFakesFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, recipes: [STUB_WITH_VIFN] } },
      ],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: handRolledFakesFile.value,
      filedUnder: { kind: "deviations", ruleSet: TOOL_RULE_SET },
      entry: { ...DEVIATION, recipe: "hand-rolled-fakes" },
    });

    expect(record).toEqual({
      outcome: "failed",
      error: [{ kind: "unknown-recipe", recipe: "hand-rolled-fakes" }],
    });
  });

  it("refuses a deviation filed under another recipe's file", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const wholeWrittenOutExpectationFile = createRepoPath(
      "hone-records/deviations/whole-written-out-expectation.json",
    );
    assert(wholeWrittenOutExpectationFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, recipes: [STUB_WITH_VIFN] } },
      ],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [],
      base: UNMEASURED,
      file: wholeWrittenOutExpectationFile.value,
      filedUnder: { kind: "deviations", ruleSet: TOOL_RULE_SET },
      entry: DEVIATION,
    });

    expect(record).toEqual({
      outcome: "failed",
      error: [{ kind: "misplaced", belongsIn: "hone-records/deviations/stub-with-vi-fn.json" }],
    });
  });
});

describe("createRecord, dependency records", () => {
  it("reads the plan's dependency record", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const dependenciesFile = createRepoPath(DEPENDENCIES_FILE);
    assert(dependenciesFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS } }],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [{ outsideDependency: "lodash" }],
      base: UNMEASURED,
      file: dependenciesFile.value,
      filedUnder: { kind: "dependency-records" },
      entry: {
        dependency: "zod",
        nativeWay: "hand-written parsing at each adapter",
        whyNotEnough: "Each adapter would repeat its own checks.",
      },
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "dependency-record",
        dependency: "zod",
        nativeWay: "hand-written parsing at each adapter",
        whyNotEnough: "Each adapter would repeat its own checks.",
      },
    });
  });

  it("keeps a peer dependency's risk to whoever runs it", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const dependenciesFile = createRepoPath(DEPENDENCIES_FILE);
    assert(dependenciesFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS } }],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [{ outsideDependency: "lodash" }],
      base: UNMEASURED,
      file: dependenciesFile.value,
      filedUnder: { kind: "dependency-records" },
      entry: {
        dependency: "eslint",
        nativeWay: "a walker of our own",
        whyNotEnough: "Teams already lint.",
        peerRisk: "A team on an older ESLint line gets a load failure.",
      },
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "dependency-record",
        dependency: "eslint",
        nativeWay: "a walker of our own",
        whyNotEnough: "Teams already lint.",
        peerRisk: "A team on an older ESLint line gets a load failure.",
      },
    });
  });

  it("refuses a dependency record that would make a named ban correct", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const dependenciesFile = createRepoPath(DEPENDENCIES_FILE);
    assert(dependenciesFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS } }],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [{ outsideDependency: "lodash" }],
      base: UNMEASURED,
      file: dependenciesFile.value,
      filedUnder: { kind: "dependency-records" },
      entry: {
        dependency: "lodash",
        nativeWay: "Array methods",
        whyNotEnough: "groupBy was missing.",
      },
    });

    expect(record).toEqual({
      outcome: "failed",
      error: [{ kind: "named-ban", dependency: "lodash" }],
    });
  });

  it.each([{ dependency: "Lodash" }, { dependency: "LODASH" }])(
    "refuses a dependency record on $dependency, since a ban is not beaten by case",
    ({ dependency }) => {
      const recordsFolder = createRepoPath(RECORDS_FOLDER);
      assert(recordsFolder.outcome === "ok");
      const dependenciesFile = createRepoPath(DEPENDENCIES_FILE);
      assert(dependenciesFile.outcome === "ok");
      const content = createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS } }],
      });

      const record = createRecord({
        content,
        recordsFolder: recordsFolder.value,
        namedBans: [{ outsideDependency: "lodash" }],
        base: UNMEASURED,
        file: dependenciesFile.value,
        filedUnder: { kind: "dependency-records" },
        entry: { dependency, nativeWay: "Array methods", whyNotEnough: "groupBy was missing." },
      });

      expect(record).toEqual({ outcome: "failed", error: [{ kind: "named-ban", dependency }] });
    },
  );

  it("reads a dependency record on a legacy package name with capitals", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const dependenciesFile = createRepoPath(DEPENDENCIES_FILE);
    assert(dependenciesFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS } }],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [{ outsideDependency: "lodash" }],
      base: UNMEASURED,
      file: dependenciesFile.value,
      filedUnder: { kind: "dependency-records" },
      entry: {
        dependency: "JSONStream",
        nativeWay: "a hand-written stream parser",
        whyNotEnough: "The payload is too large to hold.",
      },
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "dependency-record",
        dependency: "JSONStream",
        nativeWay: "a hand-written stream parser",
        whyNotEnough: "The payload is too large to hold.",
      },
    });
  });

  it.each([
    { dependency: "lodash " },
    { dependency: " lodash" },
    { dependency: "lodash/fp" },
    { dependency: "npm:lodash" },
  ])(
    "refuses a dependency written $dependency, which is not the name of one direct outside dependency",
    ({ dependency }) => {
      const recordsFolder = createRepoPath(RECORDS_FOLDER);
      assert(recordsFolder.outcome === "ok");
      const dependenciesFile = createRepoPath(DEPENDENCIES_FILE);
      assert(dependenciesFile.outcome === "ok");
      const content = createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS } }],
      });

      const record = createRecord({
        content,
        recordsFolder: recordsFolder.value,
        namedBans: [{ outsideDependency: "lodash" }],
        base: UNMEASURED,
        file: dependenciesFile.value,
        filedUnder: { kind: "dependency-records" },
        entry: { dependency, nativeWay: "Array methods", whyNotEnough: "groupBy was missing." },
      });

      expect(record).toEqual({
        outcome: "failed",
        error: [
          {
            kind: "form-refused",
            faults: [
              {
                kind: "field-refused",
                path: ["dependency"],
                refusal: { kind: "text-misformed", form: "package-name" },
              },
            ],
          },
        ],
      });
    },
  );

  it("reads a scoped dependency by its full name", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const dependenciesFile = createRepoPath(DEPENDENCIES_FILE);
    assert(dependenciesFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS } }],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [{ outsideDependency: "lodash" }],
      base: UNMEASURED,
      file: dependenciesFile.value,
      filedUnder: { kind: "dependency-records" },
      entry: {
        dependency: "@typescript-eslint/parser",
        nativeWay: "TypeScript's own parser",
        whyNotEnough: "ESLint reads only an ESTree.",
      },
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "dependency-record",
        dependency: "@typescript-eslint/parser",
        nativeWay: "TypeScript's own parser",
        whyNotEnough: "ESLint reads only an ESTree.",
      },
    });
  });
});

describe("createRecord, a named ban refuses no debt and no authorised location", () => {
  it("accepts debt at a site that uses a named ban", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const claimedTypeFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(claimedTypeFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_ITEMS, symptoms: [CLAIMED_TYPE] } },
      ],
    });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [{ outsideDependency: "lodash" }],
      base: UNMEASURED,
      file: claimedTypeFile.value,
      filedUnder: { kind: "debt", ruleSet: TOOL_RULE_SET },
      entry: { answers: "claimed-type", file: "src/collections/lodash-grouping.ts" },
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "debt",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: WHOLE_SYMPTOM,
        file: "src/collections/lodash-grouping.ts",
        holding: { held: "stated" },
      },
    });
  });

  it("accepts an authorised location at a site that uses a named ban", () => {
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const catalogue = {
      ...NO_ITEMS,
      symptoms: [CLAIMED_TYPE],
      checks: [CAST_CHECK],
      cases: [GIVES_A_VALUE_ITS_TYPE],
    };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const record = createRecord({
      content,
      recordsFolder: recordsFolder.value,
      namedBans: [{ outsideDependency: "lodash" }],
      base: UNMEASURED,
      file: authorisedFile.value,
      filedUnder: { kind: "authorised-locations", ruleSet: TOOL_RULE_SET },
      entry: { ...STATED_AUTHORISED_LOCATION, file: "src/collections/lodash-grouping.ts" },
    });

    expect(record).toEqual({
      outcome: "ok",
      value: {
        kind: "authorised-location",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: {
          reaches: "one-check",
          check: {
            name: "cast-expressions",
            symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
          },
        },
        file: "src/collections/lodash-grouping.ts",
        holding: {
          binding: {},
          held: "stated",
          owing: {
            matches: "the-catalogue",
            case: { ruleSet: "hone", name: "gives-a-value-its-type" },
            owes: { kind: "rule", ruleSet: "hone", name: "declared-not-asserted" },
          },
          whyChain: WHY_CHAIN,
        },
      },
    });
  });
});
