import { assert, describe, expect, it } from "vitest";

import type {
  Case,
  Check,
  Engine,
  Pointed,
  Principle,
  Recipe,
  RecordKind,
  Rule,
  Symptom,
  AuthorisedLocationKind,
} from "../../language-layer/symptom-catalogue.ts";
import { createCommit } from "../../repository/commit.ts";
import { repoPathOf } from "../../repository/repo-path-of.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { clauseIdOf } from "../../rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../rule-set/discipline-id-of.ts";
import { ruleSetNameOf } from "../../rule-set/rule-set-name-of.ts";
import type { PlacedRecord, SymptomReach } from "../hone-records/hone-record.ts";
import { type DebtEffectsRequest, debtOutcomesOf } from "./debt-effects.ts";

const WHOLE_SYMPTOM: SymptomReach = { reaches: "whole-symptom" };

const WALKER: Engine = { name: "walker" };

const ESLINT_ENGINE: Engine = { name: "eslint" };

const TESTS_ARE_OURS: Principle = { name: "tests-are-ours", title: "Tests are ours" };

const AT_A_BOUNDARY: Principle = {
  name: "external-behaviour-sits-at-a-boundary",
  title: "External behaviour sits at a boundary",
};

const ONE_PLACE_DECIDES: Principle = { name: "one-place-decides", title: "One place decides" };

const PORTS_DECLARED_INSIDE: Rule = {
  name: "ports-declared-inside",
  title: "Ports declared inside",
  principle: AT_A_BOUNDARY,
  standing: "accepted",
};

const WRITTEN_OUT_ANSWERS: Rule = {
  name: "written-out-answers",
  title: "Written-out answers",
  principle: TESTS_ARE_OURS,
  standing: "accepted",
};

const DOER_OR_ORCHESTRATOR: Rule = {
  name: "doer-or-orchestrator",
  title: "Doer or orchestrator",
  principle: ONE_PLACE_DECIDES,
  standing: "accepted",
};

const DECLARED_NOT_ASSERTED: Rule = {
  name: "declared-not-asserted",
  title: "Declared, not asserted",
  principle: ONE_PLACE_DECIDES,
  standing: "accepted",
};

const NEEDS_THE_CURRENT_TIME: Case = {
  name: "needs-the-current-time-a-random-value-a-new-id-or-an-outside-ordering",
  title: "Needs the current time, a random value, a new id or an outside ordering",
  standing: "accepted",
  owes: [{ kind: "principle", principle: AT_A_BOUNDARY }],
};

const DOES_ONE_JOB: Case = {
  name: "does-one-job",
  title: "Does one job",
  standing: "accepted",
  owes: [{ kind: "principle", principle: ONE_PLACE_DECIDES }],
};

const OWED_DECLARED_NOT_ASSERTED: Pointed = { kind: "rule", rule: DECLARED_NOT_ASSERTED };

const GIVES_A_VALUE_ITS_TYPE: Case = {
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

const ORDER_FILE = repoPathOf("src/orders/charge-order.ts");

const NEW_FILE = repoPathOf("src/orders/refund-order.ts");

const TOUCHED_FILE = repoPathOf("src/orders/edited-order.ts");

const LEFT_FOLDER = repoPathOf("src/legacy");

const LEFT_FILE = repoPathOf("src/legacy/old-order.ts");

const DEBT_FILE = repoPathOf("hone-records/debt/date-used-directly.json");

const CLOCK_ADDRESS = "date-used-directly#clock-sources";

const HELD_CLOCK_DEBT: PlacedRecord = {
  place: { file: DEBT_FILE, index: 0 },
  record: {
    kind: "debt",
    symptom: DATE_USED_DIRECTLY,
    reach: { reaches: "one-check", check: CLOCK_CHECK },
    file: ORDER_FILE,
    holding: { held: "stated" },
  },
};

const HELD_WHOLE_SYMPTOM_DEBT: PlacedRecord = {
  place: { file: DEBT_FILE, index: 1 },
  record: {
    kind: "debt",
    symptom: CLAIMED_TYPE,
    reach: WHOLE_SYMPTOM,
    file: ORDER_FILE,
    holding: { held: "stated" },
  },
};

const HELD_CAST_DEBT: PlacedRecord = {
  place: { file: DEBT_FILE, index: 2 },
  record: {
    kind: "debt",
    symptom: CLAIMED_TYPE,
    reach: { reaches: "one-check", check: CAST_CHECK },
    file: ORDER_FILE,
    holding: { held: "stated" },
  },
};

const REQUEST: DebtEffectsRequest = {
  sites: [
    {
      ruleSet: TOOL_RULE_SET,
      address: CLOCK_ADDRESS,
      file: ORDER_FILE,
      origin: "finding",
      findings: 2,
    },
  ],
  unrecordable: [],
  records: [],
  leave: [],
  touched: { measured: "yes", paths: new Set([TOUCHED_FILE, NEW_FILE]) },
  changed: new Set([TOUCHED_FILE, NEW_FILE]),
  totals: [],
};

describe("what record-debt does with each symptom and file the check finds", () => {
  it("records debt on a file this change left alone", () => {
    const outcomes = debtOutcomesOf(REQUEST);

    expect(outcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: ORDER_FILE,
        effect: "recorded",
        findings: 2,
      },
    ]);
  });

  it("reports a nested configuration when a file eligible for debt lies beyond the projection", () => {
    const folder = repoPathOf("src/orders");
    const unprojected = { folder, selectionFolder: repoPathOf("src"), mechanism: WALKER.name };

    const outcomes = debtOutcomesOf({
      ...REQUEST,
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: ORDER_FILE,
          origin: "finding",
          findings: 2,
          unprojected,
        },
      ],
    });

    expect(outcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: ORDER_FILE,
        effect: "nested-configuration",
        ...unprojected,
      },
    ]);
  });

  it("writes nothing for debt already held on the same symptom, check and file, and says where it sits", () => {
    const outcomes = debtOutcomesOf({ ...REQUEST, records: [HELD_CLOCK_DEBT] });

    expect(outcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: ORDER_FILE,
        effect: "already-recorded",
        heldIn: DEBT_FILE,
      },
    ]);
  });

  it("does not take Hone's debt on a symptom of the same name for a team's site", () => {
    const acme = { name: ruleSetNameOf("acme") };

    const outcomes = debtOutcomesOf({
      ...REQUEST,
      sites: [
        {
          ruleSet: acme,
          address: CLOCK_ADDRESS,
          file: ORDER_FILE,
          origin: "finding",
          findings: 2,
        },
      ],
      records: [HELD_CLOCK_DEBT],
    });

    expect(outcomes).toEqual([
      { ruleSet: acme, address: CLOCK_ADDRESS, file: ORDER_FILE, effect: "recorded", findings: 2 },
    ]);
  });

  it("reports nested configuration when a touched file is beyond the projection", () => {
    const folder = repoPathOf("src");
    const unprojected = { folder, selectionFolder: folder, mechanism: WALKER.name };

    const outcomes = debtOutcomesOf({
      ...REQUEST,
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: TOUCHED_FILE,
          origin: "finding",
          findings: 2,
          unprojected,
        },
      ],
    });

    expect(outcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: TOUCHED_FILE,
        effect: "nested-configuration",
        ...unprojected,
      },
    ]);
  });

  it("says the debt sits in the first records file that holds it when two files hold it", () => {
    const heldAgain: PlacedRecord = {
      ...HELD_CLOCK_DEBT,
      place: { file: repoPathOf("hone-records/debt/claimed-type.json"), index: 0 },
    };

    const outcomes = debtOutcomesOf({ ...REQUEST, records: [HELD_CLOCK_DEBT, heldAgain] });

    expect(outcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: ORDER_FILE,
        effect: "already-recorded",
        heldIn: DEBT_FILE,
      },
    ]);
  });

  it("holds a whole-symptom debt to its symptom and a one-check debt to its check", () => {
    const outcomes = debtOutcomesOf({
      ...REQUEST,
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: "claimed-type",
          file: ORDER_FILE,
          origin: "finding",
          findings: 2,
        },
        {
          ruleSet: TOOL_RULE_SET,
          address: "claimed-type#cast-expressions",
          file: ORDER_FILE,
          origin: "finding",
          findings: 2,
        },
      ],
      records: [HELD_WHOLE_SYMPTOM_DEBT],
    });

    expect(outcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: "claimed-type",
        file: ORDER_FILE,
        effect: "already-recorded",
        heldIn: DEBT_FILE,
      },
      {
        ruleSet: TOOL_RULE_SET,
        address: "claimed-type#cast-expressions",
        file: ORDER_FILE,
        effect: "recorded",
        findings: 2,
      },
    ]);
  });

  it("does not take another file's debt, or another check's, for this one", () => {
    const outcomes = debtOutcomesOf({
      ...REQUEST,
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: "claimed-type#cast-expressions",
          file: LEFT_FILE,
          origin: "finding",
          findings: 2,
        },
      ],
      records: [HELD_CAST_DEBT],
    });

    expect(outcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: "claimed-type#cast-expressions",
        file: LEFT_FILE,
        effect: "recorded",
        findings: 2,
      },
    ]);
  });

  it("leaves a file under a --leave path, naming the path", () => {
    const outcomes = debtOutcomesOf({
      ...REQUEST,
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: LEFT_FILE,
          origin: "finding",
          findings: 2,
        },
      ],
      leave: [LEFT_FOLDER],
    });

    expect(outcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: LEFT_FILE,
        effect: "left",
        under: LEFT_FOLDER,
      },
    ]);
  });

  it("leaves a file that is exactly a --leave path", () => {
    const outcomes = debtOutcomesOf({
      ...REQUEST,
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: ORDER_FILE,
          origin: "finding",
          findings: 2,
        },
      ],
      leave: [ORDER_FILE],
    });

    expect(outcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: ORDER_FILE,
        effect: "left",
        under: ORDER_FILE,
      },
    ]);
  });

  it("does not record debt on a file this change changed, since the run would forfeit it", () => {
    const outcomes = debtOutcomesOf({
      ...REQUEST,
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: TOUCHED_FILE,
          origin: "finding",
          findings: 2,
        },
      ],
    });

    expect(outcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: TOUCHED_FILE,
        effect: "touched",
        of: "finding",
      },
    ]);
  });

  it("refuses every new site of a check under no-new-findings when its total across the changed files would rise above landing", () => {
    const landingRevisionCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(landingRevisionCommit.outcome === "ok");
    const request: DebtEffectsRequest = {
      ...REQUEST,
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: TOUCHED_FILE,
          origin: "finding",
          findings: 2,
        },
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: NEW_FILE,
          origin: "finding",
          findings: 1,
        },
      ],
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([TOUCHED_FILE, NEW_FILE]),
        landingRevision: landingRevisionCommit.value,
      },
      totals: [{ check: CLOCK_ADDRESS, landing: 2, observed: 3, files: [TOUCHED_FILE, NEW_FILE] }],
    };

    const outcomes = debtOutcomesOf(request);

    expect(outcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: TOUCHED_FILE,
        effect: "touched",
        of: "finding",
      },
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: NEW_FILE,
        effect: "touched",
        of: "finding",
      },
    ]);
  });

  it("writes the sites of a split under no-new-findings when the check's total across the changed files stays at landing", () => {
    const landingRevisionCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(landingRevisionCommit.outcome === "ok");
    const request: DebtEffectsRequest = {
      ...REQUEST,
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: TOUCHED_FILE,
          origin: "finding",
          findings: 2,
        },
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: NEW_FILE,
          origin: "finding",
          findings: 1,
        },
      ],
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([TOUCHED_FILE, NEW_FILE]),
        landingRevision: landingRevisionCommit.value,
      },
      totals: [{ check: CLOCK_ADDRESS, landing: 3, observed: 3, files: [TOUCHED_FILE, NEW_FILE] }],
    };

    const outcomes = debtOutcomesOf(request);

    expect(outcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: TOUCHED_FILE,
        effect: "recorded",
        findings: 2,
      },
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: NEW_FILE,
        effect: "recorded",
        findings: 1,
      },
    ]);
  });

  it("refuses a changed file's site under no-new-findings when the check's landing total is unknown or the site holds a whole symptom", () => {
    const landingRevisionCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(landingRevisionCommit.outcome === "ok");
    const request: DebtEffectsRequest = {
      ...REQUEST,
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: TOUCHED_FILE,
          origin: "finding",
          findings: 1,
        },
        {
          ruleSet: TOOL_RULE_SET,
          address: "date-used-directly",
          file: TOUCHED_FILE,
          origin: "finding",
          findings: 1,
        },
      ],
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([TOUCHED_FILE, NEW_FILE]),
        landingRevision: landingRevisionCommit.value,
      },
      totals: [{ check: CLOCK_ADDRESS, landing: undefined, observed: 1, files: [TOUCHED_FILE] }],
    };

    const outcomes = debtOutcomesOf(request);

    expect(outcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: "date-used-directly",
        file: TOUCHED_FILE,
        effect: "touched",
        of: "finding",
      },
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: TOUCHED_FILE,
        effect: "touched",
        of: "finding",
      },
    ]);
  });

  it("records a new check's site on a file the change left alone under no-new-findings", () => {
    const landingRevisionCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(landingRevisionCommit.outcome === "ok");
    const request: DebtEffectsRequest = {
      ...REQUEST,
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([TOUCHED_FILE, NEW_FILE]),
        landingRevision: landingRevisionCommit.value,
      },
    };

    const outcomes = debtOutcomesOf(request);

    expect(outcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: ORDER_FILE,
        effect: "recorded",
        findings: 2,
      },
    ]);
  });

  it("does not record debt on a file this change created, since the run would forfeit it", () => {
    const outcomes = debtOutcomesOf({
      ...REQUEST,
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: NEW_FILE,
          origin: "finding",
          findings: 2,
        },
      ],
    });

    expect(outcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: NEW_FILE,
        effect: "touched",
        of: "finding",
      },
    ]);
  });

  it("says a touched file's debt came from a native exception when no finding stands there", () => {
    const outcomes = debtOutcomesOf({
      ...REQUEST,
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: TOUCHED_FILE,
          origin: "native-exception",
          findings: 0,
        },
      ],
    });

    expect(outcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: TOUCHED_FILE,
        effect: "touched",
        of: "native-exception",
      },
    ]);
  });

  it("records debt on a file this change changed when another run assesses forfeiture", () => {
    const outcomes = debtOutcomesOf({
      ...REQUEST,
      sites: [
        {
          ruleSet: TOOL_RULE_SET,
          address: CLOCK_ADDRESS,
          file: TOUCHED_FILE,
          origin: "finding",
          findings: 2,
        },
      ],
      touched: { measured: "elsewhere" },
    });

    expect(outcomes).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: TOUCHED_FILE,
        effect: "recorded",
        findings: 2,
      },
    ]);
  });

  it("gives a finding no debt can be written for its own line, ordered by file with the rest", () => {
    const outcomes = debtOutcomesOf({
      ...REQUEST,
      unrecordable: [
        { address: "CD-99#nowhere", file: LEFT_FILE, because: { kind: "no-check" } },
        { address: "CD-98#nowhere", file: ORDER_FILE, because: { kind: "no-check" } },
      ],
    });

    expect(outcomes).toEqual([
      {
        address: "CD-99#nowhere",
        file: LEFT_FILE,
        effect: "unrecordable",
        because: { kind: "no-check" },
      },
      {
        address: "CD-98#nowhere",
        file: ORDER_FILE,
        effect: "unrecordable",
        because: { kind: "no-check" },
      },
      {
        ruleSet: TOOL_RULE_SET,
        address: CLOCK_ADDRESS,
        file: ORDER_FILE,
        effect: "recorded",
        findings: 2,
      },
    ]);
  });
});
