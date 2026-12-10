import { assert, describe, expect, it } from "vitest";

import type { ClauseAddress } from "../rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import { createClauseAddress } from "../rule-set/create-clause-address.ts";
import { createRuleSetName } from "../rule-set/create-rule-set-name.ts";
import { everyOk } from "../settings/every-ok.ts";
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

const LOOP_KEYWORD_LOOPS = {
  name: "loops",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/loops.md",
  engines: [WALKER, ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const LOOP_KEYWORD_TEST_BODY = {
  name: "test-body",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/test-body.md",
  engines: [WALKER],
  forms: ["a-for-loop"],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const REBINDING_TEST_BODY = {
  name: "test-body",
  symptom: REBINDING,
  page: "rebinding/test-body.md",
  engines: [WALKER],
  forms: ["a-let"],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const createSettingsFixtures = (addresses: {
  readonly loops: ClauseAddress;
  readonly testBodyLogic: ClauseAddress;
  readonly layering: ClauseAddress;
}) => {
  const loopKeywordLoops: Check = { ...LOOP_KEYWORD_LOOPS, clause: addresses.loops };

  const loopKeywordTestBody: Check = { ...LOOP_KEYWORD_TEST_BODY, clause: addresses.testBodyLogic };

  const rebindingTestBody: Check = { ...REBINDING_TEST_BODY, clause: addresses.testBodyLogic };

  const settingsCatalogue: SymptomCatalogue = {
    principles: [NO_HIDDEN_EFFECTS],
    rules: [],
    cases: [],
    recipes: [],
    recordKinds: [AUTHORISED_LOCATION_KIND, DEBT_KIND],
    symptoms: [LOOP_KEYWORD, REBINDING],
    clauses: [
      { clause: addresses.loops, sight: { kind: "one-symptom", symptom: LOOP_KEYWORD } },
      {
        clause: addresses.testBodyLogic,
        sight: {
          kind: "symptom-by-form",
          forms: [
            { form: "a-for-loop", symptom: LOOP_KEYWORD },
            { form: "a-let", symptom: REBINDING },
          ],
        },
      },
      { clause: addresses.layering, sight: { kind: "one-symptom", symptom: REBINDING } },
    ],
    checks: [loopKeywordLoops, loopKeywordTestBody, rebindingTestBody],
    namedBans: [],
  };

  return {
    loopKeywordLoops,
    loopKeywordTestBody,
    rebindingTestBody,
    settingsCatalogue,
  };
};

describe("createClauseChecks", () => {
  it("holds each clause a check names under its address, with every check of that clause", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic", "CD-13#layering"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBodyLogic, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBodyLogic, layering });

    const clauseChecks = createClauseChecks({ catalogues: [fixtures.settingsCatalogue] });

    expect(clauseChecks).toEqual(
      new Map([
        ["CD-15#loops", [fixtures.loopKeywordLoops]],
        ["CD-27#test-body-logic", [fixtures.loopKeywordTestBody, fixtures.rebindingTestBody]],
      ]),
    );
  });

  it("holds a team's clause under its rule set's name", () => {
    const teamClause = createClauseAddress("team/TM-1#no-tmp-files");
    assert(teamClause.outcome === "ok");
    const teamCheck: Check = { ...LOOP_KEYWORD_LOOPS, clause: teamClause.value };

    const clauseChecks = createClauseChecks({
      catalogues: [{ checks: [teamCheck] }],
    });

    expect(clauseChecks).toEqual(new Map([["team/TM-1#no-tmp-files", [teamCheck]]]));
  });

  it("holds every catalogue's checks of one clause together under its address", () => {
    const teamName = createRuleSetName("team");
    assert(teamName.outcome === "ok");
    const loopsClause = createClauseAddress("CD-15#loops");
    assert(loopsClause.outcome === "ok");
    const loopKeywordLoops: Check = { ...LOOP_KEYWORD_LOOPS, clause: loopsClause.value };
    const teamCheck: Check = {
      ...loopKeywordLoops,
      symptom: { ruleSet: { name: teamName.value }, name: "loop-keyword" },
    };

    const clauseChecks = createClauseChecks({
      catalogues: [{ checks: [loopKeywordLoops] }, { checks: [teamCheck] }],
    });

    expect(clauseChecks).toEqual(new Map([["CD-15#loops", [loopKeywordLoops, teamCheck]]]));
  });

  it("holds the checks of every catalogue together, each under its own clause", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "team/CD-15#loops"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loopsClause, teamLoopsClause] = addresses.value;
    const loopKeywordLoops: Check = { ...LOOP_KEYWORD_LOOPS, clause: loopsClause };
    const teamCheck: Check = { ...loopKeywordLoops, clause: teamLoopsClause };

    const clauseChecks = createClauseChecks({
      catalogues: [{ checks: [loopKeywordLoops] }, { checks: [teamCheck] }],
    });

    expect(clauseChecks).toEqual(
      new Map([
        ["CD-15#loops", [loopKeywordLoops]],
        ["team/CD-15#loops", [teamCheck]],
      ]),
    );
  });
});

describe("mapClauseToChecks", () => {
  it("reads the checks held under a clause's address", () => {
    const loopsClause = createClauseAddress("CD-15#loops");
    assert(loopsClause.outcome === "ok");
    const loopKeywordLoops: Check = { ...LOOP_KEYWORD_LOOPS, clause: loopsClause.value };

    const checks = mapClauseToChecks({
      clauseChecks: new Map([["CD-15#loops", [loopKeywordLoops]]]),
      clause: loopsClause.value,
    });

    expect(checks).toEqual([loopKeywordLoops]);
  });

  it("reads no check for a clause nothing is held under", () => {
    const layeringClause = createClauseAddress("CD-13#layering");
    assert(layeringClause.outcome === "ok");

    const checks = mapClauseToChecks({ clauseChecks: new Map(), clause: layeringClause.value });

    expect(checks).toEqual([]);
  });
});

describe("checkNamedAt", () => {
  it("is unnamed when no check is named", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic", "CD-13#layering"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBodyLogic, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBodyLogic, layering });
    const clauseChecks = createClauseChecks({ catalogues: [fixtures.settingsCatalogue] });

    const named = checkNamedAt({
      clauseChecks,
      clause: testBodyLogic,
      address: undefined,
    });

    expect(named).toEqual({ named: "unnamed" });
  });

  it("is the check loop-keyword#test-body when the clause has it", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic", "CD-13#layering"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBodyLogic, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBodyLogic, layering });
    const clauseChecks = createClauseChecks({ catalogues: [fixtures.settingsCatalogue] });

    const named = checkNamedAt({
      clauseChecks,
      clause: testBodyLogic,
      address: "loop-keyword#test-body",
    });

    expect(named).toEqual({ named: "check", check: fixtures.loopKeywordTestBody });
  });

  it("is the check rebinding#test-body when the clause has it", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic", "CD-13#layering"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBodyLogic, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBodyLogic, layering });
    const clauseChecks = createClauseChecks({ catalogues: [fixtures.settingsCatalogue] });

    const named = checkNamedAt({
      clauseChecks,
      clause: testBodyLogic,
      address: "rebinding#test-body",
    });

    expect(named).toEqual({ named: "check", check: fixtures.rebindingTestBody });
  });

  it("is not-of-the-clause for a check of another clause", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic", "CD-13#layering"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBodyLogic, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBodyLogic, layering });
    const clauseChecks = createClauseChecks({ catalogues: [fixtures.settingsCatalogue] });
    const address = "rebinding#test-body";

    const named = checkNamedAt({ clauseChecks, clause: loops, address });

    expect(named).toEqual({ named: "not-of-the-clause", address });
  });

  it.each<{ readonly name: string; readonly address: string }>([
    { name: "a check no clause has", address: "rebinding#loops" },
    { name: "a clause address in place of a check address", address: "CD-27#test-body-logic" },
    { name: "a name with no hash", address: "nohash" },
  ])("is not-of-the-clause for $name", ({ address }) => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic", "CD-13#layering"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBodyLogic, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBodyLogic, layering });
    const clauseChecks = createClauseChecks({ catalogues: [fixtures.settingsCatalogue] });

    const named = checkNamedAt({ clauseChecks, clause: testBodyLogic, address });

    expect(named).toEqual({ named: "not-of-the-clause", address });
  });
});
