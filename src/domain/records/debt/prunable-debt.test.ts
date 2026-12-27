import { assert, describe, expect, it } from "vitest";

import type {
  Case,
  Pointed,
  Principle,
  Recipe,
  Rule,
  Check,
  Symptom,
  AuthorisedLocationKind,
} from "../../language-layer/symptom-catalogue.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../rule-set/rule-set-facts.ts";
import type { StaleRecord } from "../answering/answering.ts";
import type {
  PlacedRecord,
  SymptomReach,
  Debt,
  AuthorisedLocation,
} from "../hone-records/hone-record.ts";
import type { WhyChain } from "../why-chain.ts";
import { createPrunableDebt } from "./prunable-debt.ts";

const WHOLE_SYMPTOM: SymptomReach = { reaches: "whole-symptom" };

const CAUSAL_WHY_CHAIN: WhyChain = {
  whys: [
    {
      why: "Why does the audit refuse tracker ids in carve-out names?",
      because:
        "The audit's name matcher accepts only lowercase slugs, and tracker ids carry uppercase letters.",
      evidence: "tools/audit/name-matcher.ts:14",
    },
    {
      why: "Why does the name matcher accept only lowercase slugs?",
      because:
        "It was copied from the branch-name validator, which lowercases because git refs fold case on Windows.",
      evidence: "tools/git/branch-name.ts:8",
    },
    {
      why: "Why was the matcher copied from the branch-name validator?",
      because:
        "No shared slug type existed when the audit landed, so each tool wrote its own pattern.",
      evidence: "PR #212, merged 2026-07-02",
    },
    {
      why: "Why did no shared slug type exist when the audit landed?",
      because:
        "The values package that now holds RepoPath was split out two months after the audit.",
      evidence: "packages/values/package.json:3",
    },
    {
      why: "Why was the values package split out after the audit?",
      because:
        "The split waited on the monorepo move, which left older tools on their own patterns.",
      evidence: "docs/decisions/0007-monorepo.md:21",
    },
  ],
  rootCause:
    "Older tools still carry patterns written before the monorepo move gave them shared value types.",
  rootEvidence:
    "`git grep -n slugPattern tools/` today still returns tools/audit/name-matcher.ts:14 and no import from packages/values.",
  readback:
    "Older tools still carry pre-monorepo patterns, therefore the audit never adopted the shared slug type, therefore its matcher copied the branch-name validator's lowercase rule, therefore the audit refuses tracker ids in carve-out names.",
  owner: "capture 01a0b421",
};

const TESTS_ARE_OURS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "tests-are-ours",
  title: "Tests are ours",
};

const AT_A_BOUNDARY: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "external-behaviour-sits-at-a-boundary",
  title: "External behaviour sits at a boundary",
};

const ONE_PLACE_DECIDES: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "one-place-decides",
  title: "One place decides",
};

const PORTS_DECLARED_INSIDE: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "ports-declared-inside",
  title: "Ports declared inside",
  principle: AT_A_BOUNDARY,
  standing: "accepted",
};

const WRITTEN_OUT_ANSWERS: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "written-out-answers",
  title: "Written-out answers",
  principle: TESTS_ARE_OURS,
  standing: "accepted",
};

const DOER_OR_ORCHESTRATOR: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "doer-or-orchestrator",
  title: "Doer or orchestrator",
  principle: ONE_PLACE_DECIDES,
  standing: "accepted",
};

const DECLARED_NOT_ASSERTED: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "declared-not-asserted",
  title: "Declared, not asserted",
  principle: ONE_PLACE_DECIDES,
  standing: "accepted",
};

const NEEDS_THE_CURRENT_TIME: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "needs-the-current-time-a-random-value-a-new-id-or-an-outside-ordering",
  title: "Needs the current time, a random value, a new id or an outside ordering",
  standing: "accepted",
  owes: [{ kind: "principle", principle: AT_A_BOUNDARY }],
};

const DOES_ONE_JOB: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "does-one-job",
  title: "Does one job",
  standing: "accepted",
  owes: [{ kind: "principle", principle: ONE_PLACE_DECIDES }],
};

const OWED_DECLARED_NOT_ASSERTED: Pointed = { kind: "rule", rule: DECLARED_NOT_ASSERTED };

const GIVES_A_VALUE_ITS_TYPE: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "gives-a-value-its-type",
  title: "Gives a value its type",
  standing: "accepted",
  owes: [OWED_DECLARED_NOT_ASSERTED],
};

const WORLD_VALUES_THROUGH_A_PORT: Recipe = {
  ruleSet: "hone",
  name: "world-values-through-a-port",
  title: "World values through a port",
  standing: "accepted",
  reason: { text: "the world reaches a unit through a port", standing: "accepted" },
};

const AUTHORISED_LOCATION_KIND: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const DATE_USED_DIRECTLY: Symptom = {
  ruleSet: "hone",
  name: "date-used-directly",
  title: "Date used directly",
  seen: "Any use of `Date` outside the places that handle dates.",
  mayIndicate: [
    {
      case: NEEDS_THE_CURRENT_TIME,
      points: [
        { kind: "rule", rule: PORTS_DECLARED_INSIDE },
        { kind: "rule", rule: WRITTEN_OUT_ANSWERS },
      ],
    },
    { case: DOES_ONE_JOB, points: [{ kind: "rule", rule: DOER_OR_ORCHESTRATOR }] },
  ],
  breachUsuallySits: "in the unit that should be passed the time, often a doer doing two jobs",
  recipes: [WORLD_VALUES_THROUGH_A_PORT],
  correctUses: [
    {
      situation: "correct use",
      kind: AUTHORISED_LOCATION_KIND,
      at: "on the clock adapter",
      binds: [],
    },
  ],
};

const CLAIMED_TYPE: Symptom = {
  ruleSet: "hone",
  name: "claimed-type",
  title: "Claimed type",
  seen: "A cast.",
  mayIndicate: [
    {
      case: GIVES_A_VALUE_ITS_TYPE,
      situation: "or needs it narrower",
      points: [{ kind: "rule", rule: DECLARED_NOT_ASSERTED }],
    },
  ],
  breachUsuallySits: "at the producer",
  recipes: [],
  correctUses: [
    {
      situation: "a schema proves the type",
      kind: AUTHORISED_LOCATION_KIND,
      binds: [],
    },
  ],
};

const CAST_CHECK: Check = {
  name: "cast-expressions",
  symptom: CLAIMED_TYPE,
  page: "claimed-type/cast-expressions.md",
  engines: [],
  forms: [],
  findingSpecifics: [],
};

const ORDER_FILE = "src/orders/charge-order.ts";

const DATE_DEBT = {
  kind: "debt",
  symptom: DATE_USED_DIRECTLY,
  reach: WHOLE_SYMPTOM,
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;

const AUTHORISED_LOCATION_PLACED = {
  kind: "authorised-location",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "one-check", check: CAST_CHECK },
  holding: {
    binding: {},
    held: "stated",
    owing: {
      matches: "the-catalogue",
      case: { ruleSet: "hone", name: "gives-a-value-its-type" },
      owes: { kind: "rule", ruleSet: "hone", name: "declared-not-asserted" },
    },
    whyChain: CAUSAL_WHY_CHAIN,
  },
} satisfies Omit<AuthorisedLocation, "file">;

describe("the records prune-debt removes: those the run says to run it for", () => {
  it("removes paid debt, stale debt and forfeited debt, and says which each was", () => {
    const dateUsedDirectlyFile = createRepoPath("hone-records/debt/date-used-directly.json");
    assert(dateUsedDirectlyFile.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const claimedTypeFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
    assert(claimedTypeFile.outcome === "ok");
    const debtClaimedTypeFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(debtClaimedTypeFile.outcome === "ok");
    const dateDebt: PlacedRecord = {
      place: { file: dateUsedDirectlyFile.value, index: 0 },
      record: { ...DATE_DEBT, file: orderFile.value },
    };
    const authorisedLocationPlaced: PlacedRecord = {
      place: { file: claimedTypeFile.value, index: 0 },
      record: { ...AUTHORISED_LOCATION_PLACED, file: orderFile.value },
    };
    const claimedTypeDebt: PlacedRecord = {
      place: { file: debtClaimedTypeFile.value, index: 0 },
      record: {
        kind: "debt",
        symptom: CLAIMED_TYPE,
        reach: WHOLE_SYMPTOM,
        file: orderFile.value,
        holding: { held: "stated" },
      },
    };

    const prunableDebt = createPrunableDebt({
      paid: [{ debt: dateDebt, answeredBy: [authorisedLocationPlaced] }],
      stale: [{ placed: claimedTypeDebt, reason: "credited-nothing" }],
      forfeited: [],
    });

    expect(prunableDebt).toEqual([
      {
        place: claimedTypeDebt.place,
        debt: claimedTypeDebt.record,
        reason: "credited-nothing",
      },
      { place: dateDebt.place, debt: dateDebt.record, reason: "paid" },
    ]);
  });

  it("removes forfeited debt", () => {
    const dateUsedDirectlyFile = createRepoPath("hone-records/debt/date-used-directly.json");
    assert(dateUsedDirectlyFile.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const dateDebt: PlacedRecord = {
      place: { file: dateUsedDirectlyFile.value, index: 0 },
      record: { ...DATE_DEBT, file: orderFile.value },
    };

    const prunableDebt = createPrunableDebt({ paid: [], stale: [], forfeited: [dateDebt] });

    expect(prunableDebt).toEqual([
      { place: dateDebt.place, debt: dateDebt.record, reason: "forfeited" },
    ]);
  });

  it("removes every paid and every stale debt, not only the first of each", () => {
    const dateUsedDirectlyFile = createRepoPath("hone-records/debt/date-used-directly.json");
    assert(dateUsedDirectlyFile.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const paidFirst: PlacedRecord = {
      place: { file: dateUsedDirectlyFile.value, index: 0 },
      record: { ...DATE_DEBT, file: orderFile.value },
    };
    const paidSecond: PlacedRecord = {
      place: { file: dateUsedDirectlyFile.value, index: 1 },
      record: { ...DATE_DEBT, file: orderFile.value },
    };
    const staleFirst: PlacedRecord = {
      place: { file: dateUsedDirectlyFile.value, index: 2 },
      record: { ...DATE_DEBT, file: orderFile.value },
    };
    const staleSecond: PlacedRecord = {
      place: { file: dateUsedDirectlyFile.value, index: 3 },
      record: { ...DATE_DEBT, file: orderFile.value },
    };

    const prunableDebt = createPrunableDebt({
      paid: [
        { debt: paidFirst, answeredBy: [] },
        { debt: paidSecond, answeredBy: [] },
      ],
      stale: [
        { placed: staleFirst, reason: "credited-nothing" },
        { placed: staleSecond, reason: "credited-nothing" },
      ],
      forfeited: [],
    });

    expect(prunableDebt).toEqual([
      { place: paidFirst.place, debt: paidFirst.record, reason: "paid" },
      { place: paidSecond.place, debt: paidSecond.record, reason: "paid" },
      { place: staleFirst.place, debt: staleFirst.record, reason: "credited-nothing" },
      { place: staleSecond.place, debt: staleSecond.record, reason: "credited-nothing" },
    ]);
  });

  it("orders debt by its records file in code-unit order, so an upper-case file sorts first", () => {
    const alphaFile = createRepoPath("hone-records/debt/alpha.json");
    assert(alphaFile.outcome === "ok");
    const zetaFile = createRepoPath("hone-records/debt/Zeta.json");
    assert(zetaFile.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const alphaDebt: PlacedRecord = {
      place: { file: alphaFile.value, index: 0 },
      record: { ...DATE_DEBT, file: orderFile.value },
    };
    const zetaDebt: PlacedRecord = {
      place: { file: zetaFile.value, index: 0 },
      record: { ...DATE_DEBT, file: orderFile.value },
    };

    const prunableDebt = createPrunableDebt({
      paid: [],
      stale: [],
      forfeited: [alphaDebt, zetaDebt],
    });

    expect(prunableDebt).toEqual([
      { place: zetaDebt.place, debt: zetaDebt.record, reason: "forfeited" },
      { place: alphaDebt.place, debt: alphaDebt.record, reason: "forfeited" },
    ]);
  });

  it("leaves every record that is not debt, since its line does not say to run prune-debt", () => {
    const claimedTypeFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
    assert(claimedTypeFile.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const dependencyRecordsFile = createRepoPath("hone-records/dependency-records.json");
    assert(dependencyRecordsFile.outcome === "ok");
    const authorisedLocationPlaced: PlacedRecord = {
      place: { file: claimedTypeFile.value, index: 0 },
      record: { ...AUTHORISED_LOCATION_PLACED, file: orderFile.value },
    };
    const dependencyPlaced: PlacedRecord = {
      place: { file: dependencyRecordsFile.value, index: 0 },
      record: {
        kind: "dependency-record",
        dependency: "zod",
        nativeWay: "hand-written parsing",
        whyNotEnough: "it repeats at each adapter",
      },
    };

    const prunableDebt = createPrunableDebt({
      paid: [],
      stale: [
        { placed: authorisedLocationPlaced, reason: "credited-nothing" },
        { placed: dependencyPlaced, reason: "credited-nothing" },
      ],
      forfeited: [authorisedLocationPlaced],
    });

    expect(prunableDebt).toEqual([]);
  });

  it("removes no miscounted debt, which the commands recount instead", () => {
    const claimedTypeFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(claimedTypeFile.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const stale: StaleRecord = {
      reason: "miscounted",
      measured: "every-check",
      place: { file: claimedTypeFile.value, index: 0 },
      debt: {
        kind: "debt",
        symptom: CLAIMED_TYPE,
        reach: WHOLE_SYMPTOM,
        file: orderFile.value,
        findings: 3,
        holding: { held: "stated" },
      },
      recorded: 3,
      answered: 1,
    };

    const removed = createPrunableDebt({ paid: [], stale: [stale], forfeited: [] });

    expect(removed).toEqual([]);
  });

  it("removes nothing when the run lists nothing", () => {
    const prunableDebt = createPrunableDebt({ paid: [], stale: [], forfeited: [] });

    expect(prunableDebt).toEqual([]);
  });
});
