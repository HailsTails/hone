import { assert, describe, expect, it } from "vitest";

import type { CheckFinding } from "../finding/governance.ts";
import type { Check, Symptom } from "../language-layer/symptom-catalogue.ts";
import { createFindingCounts } from "../records/answering/finding-counts.ts";
import type { PlacedRecord } from "../records/hone-records/hone-record.ts";
import { createRepoPath } from "../repository/repo-path.ts";
import { createRuleSetName } from "../rule-set/create-rule-set-name.ts";
import { TOOL_RULE_SET } from "../rule-set/rule-set-facts.ts";
import {
  countFindingsByCheck,
  RUN_SECTION_NAMES,
  runSectionRoleOf,
  runVerdictOf,
  summariseRunFailures,
} from "./report-sections.ts";
import type { RunReport } from "./run-report.ts";

const CLAIMED_TYPE: Symptom = {
  ruleSet: "hone",
  name: "claimed-type",
  title: "Claimed type",
  seen: "A cast.",
  mayIndicate: [
    {
      case: {
        ruleSet: TOOL_RULE_SET,
        name: "gives-a-value-its-type",
        title: "Gives a value its type",
        standing: "accepted",
        owes: [
          {
            kind: "rule",
            rule: {
              ruleSet: TOOL_RULE_SET,
              name: "declared-not-asserted",
              title: "Declared, not asserted",
              principle: {
                ruleSet: TOOL_RULE_SET,
                name: "one-place-decides",
                title: "One place decides",
              },
              standing: "accepted",
            },
          },
        ],
      },
      situation: "or needs it narrower",
      points: [
        {
          kind: "rule",
          rule: {
            ruleSet: TOOL_RULE_SET,
            name: "declared-not-asserted",
            title: "Declared, not asserted",
            principle: {
              ruleSet: TOOL_RULE_SET,
              name: "one-place-decides",
              title: "One place decides",
            },
            standing: "accepted",
          },
        },
      ],
    },
  ],
  breachUsuallySits: "at the producer",
  recipes: [],
  correctUses: [
    {
      situation: "a schema proves the type",
      kind: {
        name: "authorised-location",
        title: "Authorised location",
        phrase: "an authorised location",
        todaysFormat: "authorised-location",
      },
      binds: [],
    },
  ],
};

const EMPTY_REPORT: RunReport = {
  judged: "touched-debt",
  "nested-repositories": [],
  "not-in-git": [],
  excluded: [],
  fixtures: [],
  "not-adopted": [],
  "not-run": [],
  "left-to-review": [],
  editions: [],
  forfeitures: [],
  findings: [],
  answered: [],
  held: [],
  available: [],
  stale: [],
  unjudged: [],
  forfeited: [],
  unrecorded: [],
  debtCounts: [],
  debtFindingCounts: createFindingCounts({ findings: [] }),
  misnamed: [],
  paid: [],
  refused: [],
  unmeasured: [],
  "projection-problems": [],
  assessment: [],
  "settings-notes": [],
  "record-notes": [],
  carried: [],
  symptoms: [],
};

describe("RUN_SECTION_NAMES", () => {
  it("names every section in the order the report prints them", () => {
    expect(RUN_SECTION_NAMES).toEqual([
      "excluded",
      "fixtures",
      "nested-repositories",
      "not-in-git",
      "not-adopted",
      "not-run",
      "left-to-review",
      "editions",
      "forfeitures",
      "findings",
      "answered",
      "held",
      "available",
      "stale",
      "unjudged",
      "forfeited",
      "unrecorded",
      "misnamed",
      "paid",
      "refused",
      "unmeasured",
      "assessment",
      "settings-notes",
      "record-notes",
      "carried",
      "symptoms",
      "projection-problems",
    ]);
  });
});

describe("runSectionRoleOf", () => {
  it.each([
    { section: "findings", role: "failing" },
    { section: "nested-repositories", role: "informational" },
    { section: "not-in-git", role: "informational" },
    { section: "fixtures", role: "informational" },
    { section: "answered", role: "informational" },
    { section: "forfeitures", role: "informational" },
    { section: "held", role: "informational" },
    { section: "available", role: "informational" },
    { section: "paid", role: "next-step" },
    { section: "refused", role: "failing" },
    { section: "settings-notes", role: "informational" },
    { section: "record-notes", role: "informational" },
    { section: "carried", role: "informational" },
    { section: "symptoms", role: "guidance" },
    { section: "left-to-review", role: "informational" },
  ] as const)("gives $section the role $role", ({ section, role }) => {
    const runSectionRole = runSectionRoleOf({ section });

    expect(runSectionRole).toBe(role);
  });
});

it("counts findings by qualified check in first appearance order", () => {
  const aFile = createRepoPath("src/a.ts");
  assert(aFile.outcome === "ok");
  const bFile = createRepoPath("src/b.ts");
  assert(bFile.outcome === "ok");

  const finding: CheckFinding = {
    check: "claimed-type#cast-expressions",
    ruleSet: TOOL_RULE_SET,
    engine: "eslint",
    file: aFile.value,
    anchor: { line: 1, column: 0 },
    snippet: "record as Person",
  };
  const acmeName = createRuleSetName("acme");
  assert(acmeName.outcome === "ok");
  const acme = { name: acmeName.value };

  const counts = countFindingsByCheck({
    findings: [finding, { ...finding, ruleSet: acme }, { ...finding, file: bFile.value }],
  });

  expect(counts).toEqual([
    { check: "claimed-type#cast-expressions", count: 2 },
    { check: "acme/claimed-type#cast-expressions", count: 1 },
  ]);
});

describe("runVerdictOf", () => {
  it("passes a run whose failing sections are all empty, whatever its informational sections hold", () => {
    const distFolder = createRepoPath("dist");
    assert(distFolder.outcome === "ok");

    const runVerdict = runVerdictOf({
      report: {
        ...EMPTY_REPORT,
        excluded: [distFolder.value],
        "settings-notes": [{ kind: "declared-not-read", key: "layers" }],
      },
    });

    expect(runVerdict).toBe("pass");
  });

  it("passes a run whose only entries are paid debt and a record's catalogue note, since neither fails a run", () => {
    const claimedTypeFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(claimedTypeFile.outcome === "ok");
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");
    const authorisedLocationsClaimedTypeFile = createRepoPath(
      "hone-records/authorised-locations/claimed-type.json",
    );
    assert(authorisedLocationsClaimedTypeFile.outcome === "ok");

    const debt: PlacedRecord = {
      place: { file: claimedTypeFile.value, index: 0 },
      record: {
        kind: "debt",
        symptom: CLAIMED_TYPE,
        reach: { reaches: "whole-symptom" },
        file: aFile.value,
        holding: { held: "stated" },
      },
    };
    const location: PlacedRecord = {
      place: { file: authorisedLocationsClaimedTypeFile.value, index: 0 },
      record: {
        kind: "authorised-location",
        symptom: CLAIMED_TYPE,
        reach: { reaches: "unknown-check", check: "cast-old" },
        file: aFile.value,
        holding: {
          binding: {},
          held: "carried",
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "established" },
        },
      },
    };

    const runVerdict = runVerdictOf({
      report: {
        ...EMPTY_REPORT,
        paid: [{ debt, answeredBy: [location] }],
        "record-notes": [
          {
            place: location.place,
            note: { kind: "unknown-check", symptom: CLAIMED_TYPE, check: "cast-old" },
          },
        ],
      },
    });

    expect(runVerdict).toBe("pass");
  });

  it("passes a run whose only entries are checks available to list, since an offer never fails a run", () => {
    const castExpressions: Check = {
      name: "cast-expressions",
      symptom: CLAIMED_TYPE,
      page: "claimed-type/cast-expressions.md",
      engines: [{ name: "eslint" }],
      forms: [],
      findingSpecifics: [],
    };

    const runVerdict = runVerdictOf({ report: { ...EMPTY_REPORT, available: [castExpressions] } });

    expect(runVerdict).toBe("pass");
  });

  it("passes a run whose only entries are checks left to review, since a reviewer, not the run, applies them", () => {
    const leftToReview = {
      name: "review",
      symptom: { ruleSet: TOOL_RULE_SET, name: "port-named-for-a-mechanism" },
    };

    const runVerdict = runVerdictOf({
      report: { ...EMPTY_REPORT, "left-to-review": [leftToReview] },
    });

    expect(runVerdict).toBe("pass");
  });

  it("fails a run with an entry in a failing section", () => {
    const dependencyRecordsFile = createRepoPath("hone-records/dependency-records.json");
    assert(dependencyRecordsFile.outcome === "ok");

    const runVerdict = runVerdictOf({
      report: {
        ...EMPTY_REPORT,
        refused: [
          {
            place: { file: dependencyRecordsFile.value, index: 0 },
            refusals: [{ kind: "carried-changed-since-base" }],
          },
        ],
      },
    });

    expect(runVerdict).toBe("fail");
  });
});

it("fails a run when the measured debt comparison refuses a pair", () => {
  const report: RunReport = {
    ...EMPTY_REPORT,
    judged: "counted-debt",
    checkTotals: [],
    debtComparison: { revision: "pinned", issues: [{ kind: "base-unavailable" }] },
  };

  const summary = summariseRunFailures({ report });

  expect(summary).toEqual({
    verdict: "fail",
    sections: [{ name: "debtComparison", count: 1 }],
  });
});
