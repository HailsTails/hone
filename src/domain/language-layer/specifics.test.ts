import { describe, expect, it } from "vitest";

import { mapSpecificsToReported } from "./specifics.ts";

describe("mapSpecificsToReported", () => {
  it("lists each specific a finding reports, in the order specifics are declared", () => {
    const listed = mapSpecificsToReported({
      specifics: {
        pattern: "/^\\d+$/u",
        "referenced-from": "tsconfig.json",
        "flagged-name": "git_dir",
        "target-type": "RowShape",
        "outside-party": { dependency: "zod" },
      },
    });

    expect(listed).toEqual([
      { specific: "outside-party", reported: "zod" },
      { specific: "target-type", reported: "RowShape" },
      { specific: "flagged-name", reported: "git_dir" },
      { specific: "pattern", reported: "/^\\d+$/u" },
      { specific: "referenced-from", reported: "tsconfig.json" },
    ]);
  });

  it("lists nothing for a finding that reports no specific", () => {
    const listed = mapSpecificsToReported({ specifics: {} });

    expect(listed).toEqual([]);
  });
});
