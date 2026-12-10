import { assert, describe, expect, it } from "vitest";

import type {
  Check,
  Engine,
  Principle,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../language-layer/symptom-catalogue.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { clauseIdOf } from "../../rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../rule-set/discipline-id-of.ts";
import type { Debt } from "../hone-records/hone-record.ts";
import { holdsAt, type ResolvedSite } from "./record-reach.ts";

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
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/loops.md",
  clause: LOOPS_CLAUSE,
  engines: [WALKER, ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
};

const LOOP_KEYWORD_TEST_BODY: Check = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/test-body.md",
  clause: TEST_BODY_CLAUSE,
  engines: [WALKER],
  forms: ["a-for-loop"],
  findingSpecifics: [],
};

const REBINDING_TEST_BODY: Check = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" },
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
    {
      clause: LOOPS_CLAUSE,
      sight: { kind: "one-symptom", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
    },
    {
      clause: TEST_BODY_CLAUSE,
      sight: {
        kind: "symptom-by-form",
        forms: [
          { form: "a-for-loop", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
          { form: "a-let", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
        ],
      },
    },
    {
      clause: LAYERING_CLAUSE,
      sight: { kind: "one-symptom", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
    },
  ],
  checks: [LOOP_KEYWORD_LOOPS, LOOP_KEYWORD_TEST_BODY, REBINDING_TEST_BODY],
  namedBans: [],
};

const SRC_A = "src/a.ts";

const WRITTEN_DEBT = {
  kind: "debt",
  symptom: LOOP_KEYWORD_LOOPS.symptom,
  reach: {
    reaches: "one-check",
    check: { name: "loops", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
  },
  note: "legacy loop",
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;

const createSite = (request: {
  readonly file: RepoPath;
  readonly specifics: ResolvedSite["specifics"];
}): ResolvedSite => ({
  symptom: LOOP_KEYWORD_LOOPS.symptom,
  check: LOOP_KEYWORD_LOOPS,
  file: request.file,
  specifics: request.specifics,
  recipes: [],
});

describe("a debt the upgrade writes, which names no outside party", () => {
  it("still holds a site whose party the run reports as a specifier", () => {
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");

    const holding = holdsAt({
      record: { ...WRITTEN_DEBT, file: srcA.value },
      site: createSite({ file: srcA.value, specifics: { "outside-party": "lodash" } }),
      catalogue: SETTINGS_CATALOGUE,
    });

    expect(holding).toBe("holds");
  });

  it("holds a site whose party is not reported", () => {
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");

    const holding = holdsAt({
      record: { ...WRITTEN_DEBT, file: srcA.value },
      site: createSite({ file: srcA.value, specifics: {} }),
      catalogue: SETTINGS_CATALOGUE,
    });

    expect(holding).toBe("holds");
  });
});
