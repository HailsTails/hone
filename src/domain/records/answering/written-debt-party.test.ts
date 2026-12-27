import { assert, describe, expect, it } from "vitest";

import { createRuleContent } from "../../language-layer/rule-content.ts";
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
import { TOOL_RULE_SET } from "../../rule-set/rule-set-facts.ts";
import type { Debt } from "../hone-records/hone-record.ts";
import { holdsAt, type ResolvedSite } from "../hone-records/record-reach.ts";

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

const LOOPS_CHECK: Check = {
  name: "loops",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/loops.md",
  engines: [WALKER, ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
};

const LOOP_KEYWORD_TEST_BODY: Check = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/test-body.md",
  engines: [WALKER],
  forms: [{ name: "a-for-loop", fix: "Write out each case the loop would visit." }],
  findingSpecifics: [],
};

const REBINDING_TEST_BODY: Check = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" },
  page: "rebinding/test-body.md",
  engines: [WALKER],
  forms: [
    {
      name: "a-let",
      fix: "A reassigned local makes the test depend on hidden state. Keep the expected values fixed and assert the interaction you need to observe.",
    },
  ],
  findingSpecifics: [],
};

const CATALOGUE: SymptomCatalogue = {
  principles: [NO_HIDDEN_EFFECTS],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [AUTHORISED_LOCATION_KIND, DEBT_KIND],
  symptoms: [LOOP_KEYWORD, REBINDING],
  reviewOnlyChecks: [],
  checks: [LOOPS_CHECK, LOOP_KEYWORD_TEST_BODY, REBINDING_TEST_BODY],
  namedBans: [],
};

const SRC_A = "src/a.ts";

const WRITTEN_DEBT = {
  kind: "debt",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  reach: {
    reaches: "one-check",
    check: { name: "loops", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
  },
  note: "legacy loop",
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;

const createSite = (request: {
  readonly check: Check;
  readonly file: RepoPath;
  readonly specifics: ResolvedSite["specifics"];
}): ResolvedSite => ({
  check: request.check,
  file: request.file,
  specifics: request.specifics,
  recipes: [],
});

describe("a debt the upgrade writes, which names no outside party", () => {
  it("still holds a site whose party the run reports as a specifier", () => {
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const catalogues = [{ ruleSet: TOOL_RULE_SET, catalogue: CATALOGUE }];
    const content = createRuleContent({ catalogues });

    const holding = holdsAt({
      record: { ...WRITTEN_DEBT, file: srcA.value },
      site: createSite({
        check: LOOPS_CHECK,
        file: srcA.value,
        specifics: { "outside-party": "lodash" },
      }),
      content,
    });

    expect(holding).toBe("holds");
  });

  it("holds a site whose party is not reported", () => {
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const catalogues = [{ ruleSet: TOOL_RULE_SET, catalogue: CATALOGUE }];
    const content = createRuleContent({ catalogues });

    const holding = holdsAt({
      record: { ...WRITTEN_DEBT, file: srcA.value },
      site: createSite({ check: LOOPS_CHECK, file: srcA.value, specifics: {} }),
      content,
    });

    expect(holding).toBe("holds");
  });
});
