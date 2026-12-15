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
import type { ClauseAddress } from "../../rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { createClauseAddress } from "../../rule-set/create-clause-address.ts";
import { everyOk } from "../../settings/every-ok.ts";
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

const createChecks = (addresses: {
  readonly loops: ClauseAddress;
  readonly testBody: ClauseAddress;
}) => {
  const loopsCheck: Check = {
    name: "loops",
    symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
    page: "loop-keyword/loops.md",
    clause: addresses.loops,
    engines: [WALKER, ESLINT_ENGINE],
    forms: [],
    findingSpecifics: [],
  };

  const loopKeywordTestBody: Check = {
    name: "test-body",
    symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
    page: "loop-keyword/test-body.md",
    clause: addresses.testBody,
    engines: [WALKER],
    forms: ["a-for-loop"],
    findingSpecifics: [],
  };

  const rebindingTestBody: Check = {
    name: "test-body",
    symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" },
    page: "rebinding/test-body.md",
    clause: addresses.testBody,
    engines: [WALKER],
    forms: ["a-let"],
    findingSpecifics: [],
  };

  return { loopsCheck, loopKeywordTestBody, rebindingTestBody };
};

const createCatalogue = (request: {
  readonly loops: ClauseAddress;
  readonly testBody: ClauseAddress;
  readonly layering: ClauseAddress;
  readonly checks: readonly Check[];
}): SymptomCatalogue => ({
  principles: [NO_HIDDEN_EFFECTS],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [AUTHORISED_LOCATION_KIND, DEBT_KIND],
  symptoms: [LOOP_KEYWORD, REBINDING],
  clauses: [
    {
      clause: request.loops,
      sight: { kind: "one-symptom", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
    },
    {
      clause: request.testBody,
      sight: {
        kind: "symptom-by-form",
        forms: [
          { form: "a-for-loop", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
          { form: "a-let", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
        ],
      },
    },
    {
      clause: request.layering,
      sight: { kind: "one-symptom", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
    },
  ],
  checks: request.checks,
  namedBans: [],
});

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
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic", "CD-13#layering"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const checks = createChecks({ loops, testBody });
    const catalogue = createCatalogue({
      loops,
      testBody,
      layering,
      checks: [checks.loopsCheck, checks.loopKeywordTestBody, checks.rebindingTestBody],
    });
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const holding = holdsAt({
      record: { ...WRITTEN_DEBT, file: srcA.value },
      site: createSite({
        check: checks.loopsCheck,
        file: srcA.value,
        specifics: { "outside-party": "lodash" },
      }),
      catalogue,
      content,
    });

    expect(holding).toBe("holds");
  });

  it("holds a site whose party is not reported", () => {
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic", "CD-13#layering"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const checks = createChecks({ loops, testBody });
    const catalogue = createCatalogue({
      loops,
      testBody,
      layering,
      checks: [checks.loopsCheck, checks.loopKeywordTestBody, checks.rebindingTestBody],
    });
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const holding = holdsAt({
      record: { ...WRITTEN_DEBT, file: srcA.value },
      site: createSite({ check: checks.loopsCheck, file: srcA.value, specifics: {} }),
      catalogue,
      content,
    });

    expect(holding).toBe("holds");
  });
});
