import { describe, expect, it } from "vitest";

import { reportOutputSchema, versionTwoReportOutputSchema } from "./report-output.ts";

describe("versionTwoReportOutputSchema", () => {
  it.each(["full", "actionable", "actionable-with-counts", "counts", "verdict-only"])(
    "accepts %s",
    (output) => {
      const parsed = versionTwoReportOutputSchema.safeParse(output);

      expect(parsed).toEqual({ success: true, data: output });
    },
  );

  it.each(["failures-only", "summary", "", "Full", "quiet", true])("refuses %j", (output) => {
    const parsed = versionTwoReportOutputSchema.safeParse(output);

    expect(parsed.success).toBe(false);
  });
});

describe("reportOutputSchema", () => {
  it.each(["full", "failures-only", "counts", "verdict-only"])("accepts %s", (output) => {
    const parsed = reportOutputSchema.safeParse(output);

    expect(parsed).toEqual({ success: true, data: output });
  });

  it.each(["actionable", "actionable-with-counts", "summary", "", "Full", "quiet", true])(
    "refuses %j",
    (output) => {
      const parsed = reportOutputSchema.safeParse(output);

      expect(parsed.success).toBe(false);
    },
  );
});
