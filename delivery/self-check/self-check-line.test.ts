import { describe, expect, it } from "vitest";

import { mapRunSummaryToSelfCheckLine } from "./self-check-line.ts";

describe("mapRunSummaryToSelfCheckLine", () => {
  it.each([
    {
      name: "a pass over the whole assessment",
      summary: { verdict: "pass", sections: [] },
      scope: "",
      pattern: /^self-check: pass\b[^(]*$/u,
    },
    {
      name: "a pass over part of the assessment",
      summary: { verdict: "pass", sections: [] },
      scope: " (partial assessment)",
      pattern: /\bpass \(partial assessment\)/u,
    },
    {
      name: "a failure naming each failing section and its count, in order",
      summary: {
        verdict: "fail",
        sections: [
          { name: "findings", count: 1 },
          { name: "unrecorded", count: 2 },
        ],
      },
      scope: "",
      pattern: /\bfail\b.*\bfindings \(1\), unrecorded \(2\)$/u,
    },
    {
      name: "a failure on the debt comparison, by its printed name",
      summary: { verdict: "fail", sections: [{ name: "debtComparison", count: 3 }] },
      scope: " (partial assessment)",
      pattern: /\bfail \(partial assessment\).*\bdebt comparison \(3\)$/u,
    },
  ] as const)("prints $name", ({ summary, scope, pattern }) => {
    const line = mapRunSummaryToSelfCheckLine({ summary, scope });

    expect(line).toMatch(pattern);
  });
});
