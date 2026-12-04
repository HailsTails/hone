import { describe, expect, it } from "vitest";

import { forfeitureAssessmentSchema } from "./assessment.ts";

describe("forfeitureAssessmentSchema", () => {
  it.each(["this-run", "elsewhere", "no-new-findings"])("accepts %s", (forfeiture) => {
    const read = forfeitureAssessmentSchema.safeParse(forfeiture);

    expect(read).toEqual({ success: true, data: forfeiture });
  });

  it.each(["reported", "", "Elsewhere", "skip", true])("refuses %j", (forfeiture) => {
    const read = forfeitureAssessmentSchema.safeParse(forfeiture);

    expect(read.success).toBe(false);
  });
});
