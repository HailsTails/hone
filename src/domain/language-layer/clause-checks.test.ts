import { describe, expect, it } from "vitest";

import type { ClauseAddress } from "../rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import { clauseIdOf } from "../rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../rule-set/discipline-id-of.ts";
import { ruleSetNameOf } from "../rule-set/rule-set-name-of.ts";
import { checkNamedAt, createClauseChecks, mapClauseToChecks } from "./clause-checks.ts";
import type {
  Check,
  Engine,
  Principle,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "./symptom-catalogue.ts";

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

describe("createClauseChecks", () => {
  it("holds each clause a check names under its address, with every check of that clause", () => {
    const clauseChecks = createClauseChecks({ catalogues: [SETTINGS_CATALOGUE] });

    expect(clauseChecks).toEqual(
      new Map([
        ["CD-15#loops", [LOOP_KEYWORD_LOOPS]],
        ["CD-27#test-body-logic", [LOOP_KEYWORD_TEST_BODY, REBINDING_TEST_BODY]],
      ]),
    );
  });

  it("holds a team's clause under its rule set's name", () => {
    const team = { name: ruleSetNameOf("team") };
    const teamClause = {
      ruleSet: team,
      discipline: disciplineIdOf("TM-1"),
      clause: clauseIdOf("no-tmp-files"),
    };
    const teamCheck: Check = { ...LOOP_KEYWORD_LOOPS, clause: teamClause };

    const clauseChecks = createClauseChecks({
      catalogues: [{ checks: [teamCheck] }],
    });

    expect(clauseChecks).toEqual(new Map([["team/TM-1#no-tmp-files", [teamCheck]]]));
  });

  it("holds every catalogue's checks of one clause together under its address", () => {
    const team = { name: ruleSetNameOf("team") };
    const teamCheck: Check = {
      ...LOOP_KEYWORD_LOOPS,
      symptom: { ruleSet: team, name: "loop-keyword" },
    };

    const clauseChecks = createClauseChecks({
      catalogues: [{ checks: [LOOP_KEYWORD_LOOPS] }, { checks: [teamCheck] }],
    });

    expect(clauseChecks).toEqual(new Map([["CD-15#loops", [LOOP_KEYWORD_LOOPS, teamCheck]]]));
  });

  it("holds the checks of every catalogue together, each under its own clause", () => {
    const team = { name: ruleSetNameOf("team") };
    const teamLoopsClause = { ...LOOPS_CLAUSE, ruleSet: team };
    const teamCheck: Check = { ...LOOP_KEYWORD_LOOPS, clause: teamLoopsClause };

    const clauseChecks = createClauseChecks({
      catalogues: [{ checks: [LOOP_KEYWORD_LOOPS] }, { checks: [teamCheck] }],
    });

    expect(clauseChecks).toEqual(
      new Map([
        ["CD-15#loops", [LOOP_KEYWORD_LOOPS]],
        ["team/CD-15#loops", [teamCheck]],
      ]),
    );
  });
});

describe("mapClauseToChecks", () => {
  it("reads the checks held under a clause's address", () => {
    const checks = mapClauseToChecks({
      clauseChecks: new Map([["CD-15#loops", [LOOP_KEYWORD_LOOPS]]]),
      clause: LOOPS_CLAUSE,
    });

    expect(checks).toEqual([LOOP_KEYWORD_LOOPS]);
  });

  it("reads no check for a clause nothing is held under", () => {
    const checks = mapClauseToChecks({ clauseChecks: new Map(), clause: LAYERING_CLAUSE });

    expect(checks).toEqual([]);
  });
});

describe("checkNamedAt", () => {
  it("is unnamed when no check is named", () => {
    const clauseChecks = createClauseChecks({ catalogues: [SETTINGS_CATALOGUE] });

    const named = checkNamedAt({ clauseChecks, clause: TEST_BODY_CLAUSE, address: undefined });

    expect(named).toEqual({ named: "unnamed" });
  });

  it.each<{ readonly address: string; readonly check: Check }>([
    { address: "loop-keyword#test-body", check: LOOP_KEYWORD_TEST_BODY },
    { address: "rebinding#test-body", check: REBINDING_TEST_BODY },
  ])("is the check $address when the clause has it", ({ address, check }) => {
    const clauseChecks = createClauseChecks({ catalogues: [SETTINGS_CATALOGUE] });

    const named = checkNamedAt({ clauseChecks, clause: TEST_BODY_CLAUSE, address });

    expect(named).toEqual({ named: "check", check });
  });

  it.each<{ readonly name: string; readonly clause: ClauseAddress; readonly address: string }>([
    { name: "a check of another clause", clause: LOOPS_CLAUSE, address: "rebinding#test-body" },
    { name: "a check no clause has", clause: TEST_BODY_CLAUSE, address: "rebinding#loops" },
    {
      name: "a clause address in place of a check address",
      clause: TEST_BODY_CLAUSE,
      address: "CD-27#test-body-logic",
    },
    { name: "a name with no hash", clause: TEST_BODY_CLAUSE, address: "nohash" },
  ])("is not-of-the-clause for $name", ({ clause, address }) => {
    const clauseChecks = createClauseChecks({ catalogues: [SETTINGS_CATALOGUE] });

    const named = checkNamedAt({ clauseChecks, clause, address });

    expect(named).toEqual({ named: "not-of-the-clause", address });
  });
});
