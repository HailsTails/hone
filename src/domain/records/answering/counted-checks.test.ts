import { assert, expect, it } from "vitest";

import { createRepoPath } from "../../repository/repo-path.ts";
import type { Debt } from "../hone-records/hone-record.ts";
import {
  type CountedChecks,
  type CountHolding,
  debtCountHoldingOf,
  filterCountedIssues,
  filterCountedTotals,
} from "./counted-checks.ts";
import type { DebtComparisonIssue } from "./debt-comparison.ts";

const COUNTED: CountedChecks = {
  checks: new Set(["loop-keyword#loop-statement"]),
  symptoms: new Set(["loop-keyword"]),
};

const LOOP_SYMPTOM = { ruleSet: "hone", name: "loop-keyword" } as const satisfies Debt["symptom"];

const CAST_SYMPTOM = { ruleSet: "hone", name: "claimed-type" } as const satisfies Debt["symptom"];

const ORDER = createRepoPath("src/order.ts");

it.each([
  {
    debt: "a one-check debt of a counted check",
    symptom: LOOP_SYMPTOM,
    reach: { reaches: "one-check", check: { name: "loop-statement", symptom: LOOP_SYMPTOM } },
    holding: "held-to-count",
  },
  {
    debt: "a whole-symptom debt of a counted symptom",
    symptom: LOOP_SYMPTOM,
    reach: { reaches: "whole-symptom" },
    holding: "held-to-count",
  },
  {
    debt: "a one-check debt of a check that pays on touch",
    symptom: CAST_SYMPTOM,
    reach: { reaches: "one-check", check: { name: "cast-expressions", symptom: CAST_SYMPTOM } },
    holding: "pays-on-touch",
  },
  {
    debt: "a whole-symptom debt of a symptom that pays on touch",
    symptom: CAST_SYMPTOM,
    reach: { reaches: "whole-symptom" },
    holding: "pays-on-touch",
  },
] satisfies readonly {
  readonly debt: string;
  readonly symptom: Debt["symptom"];
  readonly reach: Debt["reach"];
  readonly holding: CountHolding;
}[])("finds $debt $holding", ({ symptom, reach, holding }) => {
  assert(ORDER.outcome === "ok");
  const debt: Debt = {
    kind: "debt",
    symptom,
    reach,
    file: ORDER.value,
    holding: { held: "stated" },
  };

  const found = debtCountHoldingOf({ counted: COUNTED, debt });

  expect(found).toBe(holding);
});

it("keeps the comparison issues of counted checks and the run-wide ones", () => {
  assert(ORDER.outcome === "ok");
  const kept: readonly DebtComparisonIssue[] = [
    { kind: "base-unavailable" },
    {
      kind: "increased",
      check: "loop-keyword#loop-statement",
      files: [ORDER.value],
      ceiling: 0,
      observed: 1,
    },
    {
      kind: "whole-symptom",
      file: ORDER.value,
      symptom: "loop-keyword",
      held: "on-a-touched-file",
    },
  ];
  const dropped: readonly DebtComparisonIssue[] = [
    {
      kind: "increased",
      check: "claimed-type#cast-expressions",
      files: [ORDER.value],
      ceiling: 0,
      observed: 1,
    },
    {
      kind: "whole-symptom",
      file: ORDER.value,
      symptom: "claimed-type",
      held: "on-a-touched-file",
    },
  ];

  const issues = filterCountedIssues({ counted: COUNTED, issues: [...kept, ...dropped] });

  expect(issues).toEqual(kept);
});

it("keeps the totals of counted checks only", () => {
  assert(ORDER.outcome === "ok");
  const loop = {
    check: "loop-keyword#loop-statement",
    landing: 1,
    observed: 1,
    files: [ORDER.value],
  } as const;
  const cast = {
    check: "claimed-type#cast-expressions",
    landing: 0,
    observed: 2,
    files: [ORDER.value],
  } as const;

  const totals = filterCountedTotals({ counted: COUNTED, totals: [loop, cast] });

  expect(totals).toEqual([loop]);
});
