import { assert, describe, expect, it } from "vitest";

import type {
  Case,
  Check,
  Engine,
  Pointed,
  Principle,
  Recipe,
  Rule,
  Symptom,
  AuthorisedLocationKind,
} from "../../language-layer/symptom-catalogue.ts";
import { createCommit } from "../../repository/commit.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { clauseIdOf } from "../../rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../rule-set/discipline-id-of.ts";
import { ruleSetNameOf } from "../../rule-set/rule-set-name-of.ts";
import type {
  PlacedRecord,
  RefusedRecord,
  SymptomReach,
  Debt,
} from "../hone-records/hone-record.ts";
import { type DebtEffectsRequest, debtOutcomesOf } from "./debt-effects.ts";

const WHOLE_SYMPTOM: SymptomReach = { reaches: "whole-symptom" };

const WALKER: Engine = { name: "walker" };

const ESLINT_ENGINE: Engine = { name: "eslint" };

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
  ruleSet: TOOL_RULE_SET,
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
  ruleSet: TOOL_RULE_SET,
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
  ruleSet: TOOL_RULE_SET,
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

const CLOCK_CHECK: Check = {
  name: "clock-sources",
  symptom: DATE_USED_DIRECTLY,
  page: "date-used-directly/clock-sources.md",
  clause: {
    ruleSet: TOOL_RULE_SET,
    discipline: disciplineIdOf("CD-17"),
    clause: clauseIdOf("clock-sources"),
  },
  engines: [WALKER],
  forms: [],
  findingSpecifics: [],
};

const CAST_CHECK: Check = {
  name: "cast-expressions",
  symptom: CLAIMED_TYPE,
  page: "claimed-type/cast-expressions.md",
  clause: {
    ruleSet: TOOL_RULE_SET,
    discipline: disciplineIdOf("CD-2"),
    clause: clauseIdOf("cast-expressions"),
  },
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
};

const ORDER_FILE = "src/orders/charge-order.ts";

const NEW_FILE = "src/orders/refund-order.ts";

const TOUCHED_FILE = "src/orders/edited-order.ts";

const LEFT_FOLDER = "src/legacy";

const LEFT_FILE = "src/legacy/old-order.ts";

const DEBT_FILE = "hone-records/debt/date-used-directly.json";

const CLOCK_ADDRESS = "date-used-directly#clock-sources";

const HELD_CLOCK_DEBT = {
  kind: "debt",
  symptom: DATE_USED_DIRECTLY,
  reach: { reaches: "one-check", check: CLOCK_CHECK },
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;

const HELD_WHOLE_SYMPTOM_DEBT = {
  kind: "debt",
  symptom: CLAIMED_TYPE,
  reach: WHOLE_SYMPTOM,
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;

const HELD_CAST_DEBT = {
  kind: "debt",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "one-check", check: CAST_CHECK },
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;

const REQUEST = {
  unrecordable: [],
  records: [],
  refused: [],
  leave: [],
  totals: [],
} satisfies Omit<DebtEffectsRequest, "sites" | "touched" | "changed">;

const CLOCK_SITE = {
  ruleSet: TOOL_RULE_SET,
  address: CLOCK_ADDRESS,
  origin: "finding",
  findings: 2,
} satisfies Omit<DebtEffectsRequest["sites"][number], "file">;

const LANDING_REVISION = "1234567890abcdef1234567890abcdef12345678";

describe("what record-debt does with each symptom and file the check finds", () => {
  it("records debt on a file this change left alone", () => {
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");
    const newFile = createRepoPath(NEW_FILE);
    assert(newFile.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const debtOutcomes = debtOutcomesOf({
      ...REQUEST,
      sites: [{ ...CLOCK_SITE, file: orderFile.value }],
      touched: { measured: "yes", paths: new Set([touchedFile.value, newFile.value]) },
      changed: new Set([touchedFile.value, newFile.value]),
    });

    expect(debtOutcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: orderFile.value,
        effect: "recorded",
        findings: 2,
      },
    ]);
  });

  it("reports a nested configuration when a file eligible for debt lies beyond the projection", () => {
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");
    const newFile = createRepoPath(NEW_FILE);
    assert(newFile.outcome === "ok");
    const ordersFolder = createRepoPath("src/orders");
    assert(ordersFolder.outcome === "ok");
    const srcFolder = createRepoPath("src");
    assert(srcFolder.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const folder = ordersFolder.value;
    const unprojected = { folder, selectionFolder: srcFolder.value, mechanism: WALKER.name };

    const debtOutcomes = debtOutcomesOf({
      ...REQUEST,
      touched: { measured: "yes", paths: new Set([touchedFile.value, newFile.value]) },
      changed: new Set([touchedFile.value, newFile.value]),
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: orderFile.value,
          origin: "finding",
          findings: 2,
          unprojected,
        },
      ],
    });

    expect(debtOutcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: orderFile.value,
        effect: "nested-configuration",
        ...unprojected,
      },
    ]);
  });

  it("writes nothing for debt already held on the same symptom, check and file, and says where it sits", () => {
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");
    const newFile = createRepoPath(NEW_FILE);
    assert(newFile.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const heldClockDebt: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...HELD_CLOCK_DEBT, file: orderFile.value },
    };

    const debtOutcomes = debtOutcomesOf({
      ...REQUEST,
      sites: [{ ...CLOCK_SITE, file: orderFile.value }],
      touched: { measured: "yes", paths: new Set([touchedFile.value, newFile.value]) },
      changed: new Set([touchedFile.value, newFile.value]),
      records: [heldClockDebt],
    });

    expect(debtOutcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: orderFile.value,
        effect: "already-recorded",
        heldIn: debtFile.value,
      },
    ]);
  });

  it("writes nothing for debt the reading refused only for its carried standing, as its record still holds the check and file", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const refused: RefusedRecord = {
      place: { file: debtFile.value, index: 0 },
      refusals: [{ kind: "carried-changed-since-base" }],
      written: { ...HELD_CLOCK_DEBT, file: orderFile.value },
    };

    const debtOutcomes = debtOutcomesOf({
      ...REQUEST,
      sites: [{ ...CLOCK_SITE, file: orderFile.value }],
      touched: { measured: "yes", paths: new Set() },
      changed: new Set(),
      refused: [refused],
    });

    expect(debtOutcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: orderFile.value,
        effect: "already-recorded",
        heldIn: debtFile.value,
      },
    ]);
  });

  it("records debt beside a refused record that names no record as written", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const refused: RefusedRecord = {
      place: { file: debtFile.value, index: 0 },
      refusals: [{ kind: "carried-changed-since-base" }],
    };

    const debtOutcomes = debtOutcomesOf({
      ...REQUEST,
      sites: [{ ...CLOCK_SITE, file: orderFile.value }],
      touched: { measured: "yes", paths: new Set() },
      changed: new Set(),
      refused: [refused],
    });

    expect(debtOutcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: orderFile.value,
        effect: "recorded",
        findings: 2,
      },
    ]);
  });

  it("does not take Hone's debt on a symptom of the same name for a team's site", () => {
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");
    const newFile = createRepoPath(NEW_FILE);
    assert(newFile.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const heldClockDebt: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...HELD_CLOCK_DEBT, file: orderFile.value },
    };

    const acme = { name: ruleSetNameOf("acme") };

    const debtOutcomes = debtOutcomesOf({
      ...REQUEST,
      touched: { measured: "yes", paths: new Set([touchedFile.value, newFile.value]) },
      changed: new Set([touchedFile.value, newFile.value]),
      sites: [
        {
          ruleSet: acme,
          address: CLOCK_ADDRESS,
          file: orderFile.value,
          origin: "finding",
          findings: 2,
        },
      ],
      records: [heldClockDebt],
    });

    expect(debtOutcomes).toEqual([
      {
        ruleSet: acme,
        address: CLOCK_ADDRESS,
        file: orderFile.value,
        effect: "recorded",
        findings: 2,
      },
    ]);
  });

  it("reports nested configuration when a touched file is beyond the projection", () => {
    const newFile = createRepoPath(NEW_FILE);
    assert(newFile.outcome === "ok");
    const srcFolder = createRepoPath("src");
    assert(srcFolder.outcome === "ok");
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");

    const folder = srcFolder.value;
    const unprojected = { folder, selectionFolder: folder, mechanism: WALKER.name };

    const debtOutcomes = debtOutcomesOf({
      ...REQUEST,
      touched: { measured: "yes", paths: new Set([touchedFile.value, newFile.value]) },
      changed: new Set([touchedFile.value, newFile.value]),
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: touchedFile.value,
          origin: "finding",
          findings: 2,
          unprojected,
        },
      ],
    });

    expect(debtOutcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: touchedFile.value,
        effect: "nested-configuration",
        ...unprojected,
      },
    ]);
  });

  it("says the debt sits in the first records file that holds it when two files hold it", () => {
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");
    const newFile = createRepoPath(NEW_FILE);
    assert(newFile.outcome === "ok");
    const claimedTypeFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(claimedTypeFile.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const heldClockDebt: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...HELD_CLOCK_DEBT, file: orderFile.value },
    };

    const heldAgain: PlacedRecord = {
      ...heldClockDebt,
      place: { file: claimedTypeFile.value, index: 0 },
    };

    const debtOutcomes = debtOutcomesOf({
      ...REQUEST,
      sites: [{ ...CLOCK_SITE, file: orderFile.value }],
      touched: { measured: "yes", paths: new Set([touchedFile.value, newFile.value]) },
      changed: new Set([touchedFile.value, newFile.value]),
      records: [heldClockDebt, heldAgain],
    });

    expect(debtOutcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: orderFile.value,
        effect: "already-recorded",
        heldIn: debtFile.value,
      },
    ]);
  });

  it("holds a whole-symptom debt to its symptom and a one-check debt to its check", () => {
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");
    const newFile = createRepoPath(NEW_FILE);
    assert(newFile.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const heldWholeSymptomDebt: PlacedRecord = {
      place: { file: debtFile.value, index: 1 },
      record: { ...HELD_WHOLE_SYMPTOM_DEBT, file: orderFile.value },
    };

    const debtOutcomes = debtOutcomesOf({
      ...REQUEST,
      touched: { measured: "yes", paths: new Set([touchedFile.value, newFile.value]) },
      changed: new Set([touchedFile.value, newFile.value]),
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: "claimed-type",
          file: orderFile.value,
          origin: "finding",
          findings: 2,
        },
        {
          ruleSet: TOOL_RULE_SET,
          address: "claimed-type#cast-expressions",
          file: orderFile.value,
          origin: "finding",
          findings: 2,
        },
      ],
      records: [heldWholeSymptomDebt],
    });

    expect(debtOutcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: "claimed-type",
        file: orderFile.value,
        effect: "already-recorded",
        heldIn: debtFile.value,
      },
      {
        ruleSet: TOOL_RULE_SET,
        address: "claimed-type#cast-expressions",
        file: orderFile.value,
        effect: "recorded",
        findings: 2,
      },
    ]);
  });

  it("does not take another file's debt, or another check's, for this one", () => {
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");
    const newFile = createRepoPath(NEW_FILE);
    assert(newFile.outcome === "ok");
    const leftFile = createRepoPath(LEFT_FILE);
    assert(leftFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const heldCastDebt: PlacedRecord = {
      place: { file: debtFile.value, index: 2 },
      record: { ...HELD_CAST_DEBT, file: orderFile.value },
    };

    const debtOutcomes = debtOutcomesOf({
      ...REQUEST,
      touched: { measured: "yes", paths: new Set([touchedFile.value, newFile.value]) },
      changed: new Set([touchedFile.value, newFile.value]),
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: "claimed-type#cast-expressions",
          file: leftFile.value,
          origin: "finding",
          findings: 2,
        },
      ],
      records: [heldCastDebt],
    });

    expect(debtOutcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: "claimed-type#cast-expressions",
        file: leftFile.value,
        effect: "recorded",
        findings: 2,
      },
    ]);
  });

  it("leaves a file under a --leave path, naming the path", () => {
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");
    const newFile = createRepoPath(NEW_FILE);
    assert(newFile.outcome === "ok");
    const leftFile = createRepoPath(LEFT_FILE);
    assert(leftFile.outcome === "ok");
    const leftFolder = createRepoPath(LEFT_FOLDER);
    assert(leftFolder.outcome === "ok");

    const debtOutcomes = debtOutcomesOf({
      ...REQUEST,
      touched: { measured: "yes", paths: new Set([touchedFile.value, newFile.value]) },
      changed: new Set([touchedFile.value, newFile.value]),
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: leftFile.value,
          origin: "finding",
          findings: 2,
        },
      ],
      leave: [leftFolder.value],
    });

    expect(debtOutcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: leftFile.value,
        effect: "left",
        under: leftFolder.value,
      },
    ]);
  });

  it("leaves a file that is exactly a --leave path", () => {
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");
    const newFile = createRepoPath(NEW_FILE);
    assert(newFile.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const debtOutcomes = debtOutcomesOf({
      ...REQUEST,
      touched: { measured: "yes", paths: new Set([touchedFile.value, newFile.value]) },
      changed: new Set([touchedFile.value, newFile.value]),
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: orderFile.value,
          origin: "finding",
          findings: 2,
        },
      ],
      leave: [orderFile.value],
    });

    expect(debtOutcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: orderFile.value,
        effect: "left",
        under: orderFile.value,
      },
    ]);
  });

  it("does not record debt on a file this change changed, since the run would forfeit it", () => {
    const newFile = createRepoPath(NEW_FILE);
    assert(newFile.outcome === "ok");
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");

    const debtOutcomes = debtOutcomesOf({
      ...REQUEST,
      touched: { measured: "yes", paths: new Set([touchedFile.value, newFile.value]) },
      changed: new Set([touchedFile.value, newFile.value]),
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: touchedFile.value,
          origin: "finding",
          findings: 2,
        },
      ],
    });

    expect(debtOutcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: touchedFile.value,
        effect: "touched",
        of: "finding",
      },
    ]);
  });

  it("refuses every new site of a check under no-new-findings when its total across the changed files would rise above landing", () => {
    const landingRevisionCommit = createCommit(LANDING_REVISION);
    assert(landingRevisionCommit.outcome === "ok");
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");
    const newFile = createRepoPath(NEW_FILE);
    assert(newFile.outcome === "ok");

    const request: DebtEffectsRequest = {
      ...REQUEST,
      changed: new Set([touchedFile.value, newFile.value]),
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: touchedFile.value,
          origin: "finding",
          findings: 2,
        },
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: newFile.value,
          origin: "finding",
          findings: 1,
        },
      ],
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([touchedFile.value, newFile.value]),
        landingRevision: landingRevisionCommit.value,
      },
      totals: [
        {
          check: CLOCK_ADDRESS,
          landing: 2,
          observed: 3,
          files: [touchedFile.value, newFile.value],
        },
      ],
    };

    const outcomes = debtOutcomesOf(request);

    expect(outcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: touchedFile.value,
        effect: "touched",
        of: "finding",
      },
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: newFile.value,
        effect: "touched",
        of: "finding",
      },
    ]);
  });

  it("writes the sites of a split under no-new-findings when the check's total across the changed files stays at landing", () => {
    const landingRevisionCommit = createCommit(LANDING_REVISION);
    assert(landingRevisionCommit.outcome === "ok");
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");
    const newFile = createRepoPath(NEW_FILE);
    assert(newFile.outcome === "ok");

    const request: DebtEffectsRequest = {
      ...REQUEST,
      changed: new Set([touchedFile.value, newFile.value]),
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: touchedFile.value,
          origin: "finding",
          findings: 2,
        },
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: newFile.value,
          origin: "finding",
          findings: 1,
        },
      ],
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([touchedFile.value, newFile.value]),
        landingRevision: landingRevisionCommit.value,
      },
      totals: [
        {
          check: CLOCK_ADDRESS,
          landing: 3,
          observed: 3,
          files: [touchedFile.value, newFile.value],
        },
      ],
    };

    const outcomes = debtOutcomesOf(request);

    expect(outcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: touchedFile.value,
        effect: "recorded",
        findings: 2,
      },
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: newFile.value,
        effect: "recorded",
        findings: 1,
      },
    ]);
  });

  it("refuses a changed file's site under no-new-findings when the check's landing total is unknown or the site holds a whole symptom", () => {
    const landingRevisionCommit = createCommit(LANDING_REVISION);
    assert(landingRevisionCommit.outcome === "ok");
    const newFile = createRepoPath(NEW_FILE);
    assert(newFile.outcome === "ok");
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");

    const request: DebtEffectsRequest = {
      ...REQUEST,
      changed: new Set([touchedFile.value, newFile.value]),
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: touchedFile.value,
          origin: "finding",
          findings: 1,
        },
        {
          ruleSet: TOOL_RULE_SET,
          address: "date-used-directly",
          file: touchedFile.value,
          origin: "finding",
          findings: 1,
        },
      ],
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([touchedFile.value, newFile.value]),
        landingRevision: landingRevisionCommit.value,
      },
      totals: [
        { check: CLOCK_ADDRESS, landing: undefined, observed: 1, files: [touchedFile.value] },
      ],
    };

    const outcomes = debtOutcomesOf(request);

    expect(outcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: "date-used-directly",
        file: touchedFile.value,
        effect: "touched",
        of: "finding",
      },
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: touchedFile.value,
        effect: "touched",
        of: "finding",
      },
    ]);
  });

  it("records a new check's site on a file the change left alone under no-new-findings", () => {
    const landingRevisionCommit = createCommit(LANDING_REVISION);
    assert(landingRevisionCommit.outcome === "ok");
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");
    const newFile = createRepoPath(NEW_FILE);
    assert(newFile.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const request: DebtEffectsRequest = {
      ...REQUEST,
      sites: [{ ...CLOCK_SITE, file: orderFile.value }],
      changed: new Set([touchedFile.value, newFile.value]),
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([touchedFile.value, newFile.value]),
        landingRevision: landingRevisionCommit.value,
      },
    };

    const outcomes = debtOutcomesOf(request);

    expect(outcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: orderFile.value,
        effect: "recorded",
        findings: 2,
      },
    ]);
  });

  it("does not record debt on a file this change created, since the run would forfeit it", () => {
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");
    const newFile = createRepoPath(NEW_FILE);
    assert(newFile.outcome === "ok");

    const debtOutcomes = debtOutcomesOf({
      ...REQUEST,
      touched: { measured: "yes", paths: new Set([touchedFile.value, newFile.value]) },
      changed: new Set([touchedFile.value, newFile.value]),
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: newFile.value,
          origin: "finding",
          findings: 2,
        },
      ],
    });

    expect(debtOutcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: newFile.value,
        effect: "touched",
        of: "finding",
      },
    ]);
  });

  it("says a touched file's debt came from a native exception when no finding stands there", () => {
    const newFile = createRepoPath(NEW_FILE);
    assert(newFile.outcome === "ok");
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");

    const debtOutcomes = debtOutcomesOf({
      ...REQUEST,
      touched: { measured: "yes", paths: new Set([touchedFile.value, newFile.value]) },
      changed: new Set([touchedFile.value, newFile.value]),
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: touchedFile.value,
          origin: "native-exception",
          findings: 0,
        },
      ],
    });

    expect(debtOutcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: touchedFile.value,
        effect: "touched",
        of: "native-exception",
      },
    ]);
  });

  it("records debt on a file this change changed when another run assesses forfeiture", () => {
    const newFile = createRepoPath(NEW_FILE);
    assert(newFile.outcome === "ok");
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");

    const debtOutcomes = debtOutcomesOf({
      ...REQUEST,
      changed: new Set([touchedFile.value, newFile.value]),
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: touchedFile.value,
          origin: "finding",
          findings: 2,
        },
      ],
      touched: { measured: "elsewhere" },
    });

    expect(debtOutcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: touchedFile.value,
        effect: "recorded",
        findings: 2,
      },
    ]);
  });

  it("gives a finding no debt can be written for its own line, ordered by file with the rest", () => {
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");
    const newFile = createRepoPath(NEW_FILE);
    assert(newFile.outcome === "ok");
    const leftFile = createRepoPath(LEFT_FILE);
    assert(leftFile.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const debtOutcomes = debtOutcomesOf({
      ...REQUEST,
      sites: [{ ...CLOCK_SITE, file: orderFile.value }],
      touched: { measured: "yes", paths: new Set([touchedFile.value, newFile.value]) },
      changed: new Set([touchedFile.value, newFile.value]),
      unrecordable: [
        { address: "CD-99#nowhere", file: leftFile.value, because: { kind: "no-check" } },
        { address: "CD-98#nowhere", file: orderFile.value, because: { kind: "no-check" } },
      ],
    });

    expect(debtOutcomes).toEqual([
      {
        address: "CD-99#nowhere",
        file: leftFile.value,
        effect: "unrecordable",
        because: { kind: "no-check" },
      },
      {
        address: "CD-98#nowhere",
        file: orderFile.value,
        effect: "unrecordable",
        because: { kind: "no-check" },
      },
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: orderFile.value,
        effect: "recorded",
        findings: 2,
      },
    ]);
  });
});
