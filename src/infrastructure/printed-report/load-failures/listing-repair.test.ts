import { describe, expect, it } from "vitest";

import { mapListingToRepair } from "./listing-repair.ts";

describe("mapListingToRepair", () => {
  it.each([
    { listing: "unlisted", expected: "list-the-check" },
    { listing: "not-run", expected: "run-the-check" },
    { listing: "not-adopted", expected: "run-the-check" },
  ] as const)("repairs a check that is $listing with $expected", ({ listing, expected }) => {
    const repair = mapListingToRepair({ listing });

    expect(repair).toBe(expected);
  });
});
