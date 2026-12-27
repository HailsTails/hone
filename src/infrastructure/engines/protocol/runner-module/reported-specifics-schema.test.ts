import { describe, expect, it } from "vitest";

import { reportedSpecificsSchema } from "./reported-specifics-schema.ts";

describe("reportedSpecificsSchema", () => {
  it.each(["node:fs", { dependency: "fs" }])(
    "keeps each specific a finding reports, as written for %j",
    (party) => {
      const reported = { "outside-party": party, "target-type": "ReadonlyArray<RowShape>" };

      const parsed = reportedSpecificsSchema.safeParse(reported);

      expect(parsed).toEqual({ success: true, data: reported });
    },
  );

  it.each([
    { name: "an empty value", reported: { "target-type": "" } },
    { name: "a specific Hone does not know", reported: { "owner-name": "Thing" } },
  ])("refuses $name", ({ reported }) => {
    const parsed = reportedSpecificsSchema.safeParse(reported);

    expect(parsed.success).toBe(false);
  });
});
