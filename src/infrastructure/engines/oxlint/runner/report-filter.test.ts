import { describe, expect, it } from "vitest";

import { listKeptReports } from "./report-filter.ts";

describe("listKeptReports", () => {
  it.each([
    "expect.anything()",
    "detail: expect.any(String)",
    '"exports#main": expect.stringMatching(/dist/u)',
    "'a': expect.not.stringContaining(\"b\")",
    "[key]: expect.closeTo(0.3)",
    "matcher = expect.arrayContaining([1])",
    "matcher: Matcher<string> = expect.any(String)",
    "detail:\n  expect\n    .any(String)",
  ])("leaves out %s where asymmetric matchers are left out", (spanText) => {
    const kept = listKeptReports({ leavesOut: "asymmetric-matchers", reports: [{ spanText }] });

    expect(kept).toEqual([]);
  });

  it.each([
    "user = JSON.parse(text)",
    "user: User = JSON.parse(text)",
    "output",
    "expected = expect",
    "body: await expectation.read()",
    'text: read("a: expect.any(String)")',
    "text: read(expect.any(String))",
  ])("keeps %s where asymmetric matchers are left out", (spanText) => {
    const kept = listKeptReports({ leavesOut: "asymmetric-matchers", reports: [{ spanText }] });

    expect(kept).toEqual([{ spanText }]);
  });

  it("keeps a matcher where nothing is left out", () => {
    const reports = [{ spanText: "detail: expect.any(String)" }];

    const kept = listKeptReports({ leavesOut: undefined, reports });

    expect(kept).toEqual(reports);
  });
});
