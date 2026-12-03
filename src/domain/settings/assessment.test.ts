import { describe, expect, it } from "vitest";

import { type Assessment, assessmentInEffect, type ForfeitureAssessment } from "./assessment.ts";

describe("assessmentInEffect", () => {
  it.each<ForfeitureAssessment>(["elsewhere", "no-new-findings"])(
    "is the configured %s when no forfeiture is requested for the run",
    (forfeiture) => {
      const inEffect = assessmentInEffect({
        requested: { forfeiture: undefined },
        configured: { forfeiture },
      });

      expect(inEffect).toEqual({ forfeiture });
    },
  );

  it.each<[ForfeitureAssessment, ForfeitureAssessment]>([
    ["this-run", "elsewhere"],
    ["elsewhere", "this-run"],
    ["elsewhere", "elsewhere"],
    ["no-new-findings", "this-run"],
    ["this-run", "no-new-findings"],
  ])("is the requested forfeiture %s over the configured %s", (requested, configured) => {
    const expected: Assessment = { forfeiture: requested };

    expect(
      assessmentInEffect({
        requested: { forfeiture: requested },
        configured: { forfeiture: configured },
      }),
    ).toEqual(expected);
  });
});
