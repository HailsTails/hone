import { assert, describe, expect, it } from "vitest";

import { DOC_SECTIONS } from "../../../domain/report/doc-section.ts";
import { assessmentSchema, DEFAULT_ASSESSMENT } from "./assessment.ts";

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

describe("assessmentSchema removed waived clauses", () => {
  it.each(["run", "not-run"])(
    "refuses waivedClauses %s and says how clauses now state it",
    (waivedClauses) => {
      const assessment = { waivedClauses };

      const read = assessmentSchema.safeParse(assessment);

      assert(!read.success);
      expect(read.error.issues).toEqual([
        {
          code: "unrecognized_keys",
          keys: ["waivedClauses"],
          path: [],
          message: expect.stringMatching(/^removed: "waivedClauses".*"not-run".*"not-adopted"/),
        },
      ]);
      expect(read.error.issues).toEqual([
        {
          code: "unrecognized_keys",
          keys: ["waivedClauses"],
          path: [],
          message: expect.stringContaining(DOC_SECTIONS.waivedClauses.heading),
        },
      ]);
    },
  );

  it("names the removed key apart from a key this version does not assess", () => {
    const assessment = { waivedClauses: "not-run", eslint: { evidence: "hone" } };

    const read = assessmentSchema.safeParse(assessment);

    assert(!read.success);
    expect(read.error.issues).toEqual([
      {
        code: "unrecognized_keys",
        keys: ["waivedClauses", "eslint"],
        path: [],
        message: expect.stringMatching(/^removed: "waivedClauses".*"eslint".*"forfeiture"/),
      },
    ]);
  });
});
