import { describe, expect, it } from "vitest";

import { createSpanSpecifics } from "./span-specifics.ts";

describe("createSpanSpecifics", () => {
  it.each([
    { name: "a plain identifier", spanText: "GIT_DIR", flaggedName: "GIT_DIR" },
    { name: "a typed parameter", spanText: "git_dir: string", flaggedName: "git_dir" },
  ] as const)(
    "reports the name $name declares as the flagged name",
    ({ spanText, flaggedName }) => {
      const reported = ["flagged-name"] as const;

      const fields = createSpanSpecifics({ reported, spanText });

      expect(fields).toStrictEqual({ specifics: { "flagged-name": flaggedName } });
    },
  );

  it.each([
    { name: "no specific", reported: [] },
    { name: "only specifics its piece reports", reported: ["outside-party", "target-type"] },
    { name: "a pattern, which its piece reports", reported: ["pattern"] },
    { name: "only the config it was referenced from", reported: ["referenced-from"] },
  ] as const)("adds no specifics when the check reports $name", ({ reported }) => {
    const fields = createSpanSpecifics({ reported, spanText: "GIT_DIR" });

    expect(fields).toStrictEqual({});
  });

  it("reports no flagged name for a span that holds no name", () => {
    const reported = ["flagged-name"] as const;

    const fields = createSpanSpecifics({ reported, spanText: "[key]" });

    expect(fields).toStrictEqual({});
  });
});
