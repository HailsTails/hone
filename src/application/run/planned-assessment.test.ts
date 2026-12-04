import { describe, expect, it } from "vitest";

import type { ForfeitureAssessment } from "../../domain/settings/assessment.ts";
import { createPlannedAssessment } from "./planned-assessment.ts";

describe("createPlannedAssessment", () => {
  it.each<[ForfeitureAssessment, string | undefined]>([
    ["this-run", undefined],
    ["elsewhere", "origin/main"],
    ["no-new-findings", "1234567890abcdef1234567890abcdef12345678"],
    ["no-new-findings", "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef"],
  ])("plans %s with base revision %s", (forfeiture, baseRevision) => {
    const planned = createPlannedAssessment({ assessment: { forfeiture }, baseRevision });

    expect(planned).toEqual({ outcome: "ok", value: { forfeiture } });
  });

  it.each([undefined, "origin/main", "HEAD", "1234567", "1234567890abcdef1234567890abcdef1234567"])(
    "refuses no-new-findings with base revision %s",
    (baseRevision) => {
      const planned = createPlannedAssessment({
        assessment: { forfeiture: "no-new-findings" },
        baseRevision,
      });

      expect(planned).toEqual({
        outcome: "failed",
        error: { context: "shared", failure: { kind: "landing-revision-required" } },
      });
    },
  );
});
