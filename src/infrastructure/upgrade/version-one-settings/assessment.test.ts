import { describe, expect, it } from "vitest";

import { assessmentSchema, DEFAULT_ASSESSMENT, mapConcernToFault } from "./assessment.ts";

describe("assessmentSchema", () => {
  it("is the default assessment for an empty object", () => {
    const empty = {};

    const read = assessmentSchema.parse(empty);

    expect(read).toEqual(DEFAULT_ASSESSMENT);
  });

  it("assesses forfeiture in this run by default", () => {
    expect(DEFAULT_ASSESSMENT).toEqual({ forfeiture: "this-run" });
  });

  it("reads forfeiture elsewhere", () => {
    const assessment = { forfeiture: "elsewhere" };

    const read = assessmentSchema.parse(assessment);

    expect(read).toEqual({ forfeiture: "elsewhere" });
  });

  it.each([
    ["eslint", { eslint: { evidence: "hone" } }],
    ["an unknown key", { lint: "skip" }],
    ["the removed waivedClauses", { waivedClauses: "not-run" }],
  ])("refuses %s, which this release does not assess", (_key, assessment) => {
    const read = assessmentSchema.safeParse(assessment);

    expect(read.success).toBe(false);
  });

  it.each([
    ["a forfeiture that is not one of the two", { forfeiture: "reported" }],
    ["no-new-findings, which version 1 does not take", { forfeiture: "no-new-findings" }],
    ["a null forfeiture", { forfeiture: null }],
    ["a forfeiture list", { forfeiture: ["elsewhere"] }],
  ])("refuses %s", (_shape, assessment) => {
    const read = assessmentSchema.safeParse(assessment);

    expect(read.success).toBe(false);
  });
});

describe("mapConcernToFault", () => {
  it("tells the removed waivedClauses apart", () => {
    const concern = "waivedClauses";

    const fault = mapConcernToFault({ concern });

    expect(fault).toEqual({ kind: "waived-clauses-removed" });
  });

  it("names a concern assessment doesn't take beside the one it takes", () => {
    const concern = "lint";

    const fault = mapConcernToFault({ concern });

    expect(fault).toEqual({ kind: "assessment-unknown", concern: "lint", taken: ["forfeiture"] });
  });
});
