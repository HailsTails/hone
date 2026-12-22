import { describe, expect, it } from "vitest";

import type { CheckSettingsListing } from "../../../domain/settings/check-choices.ts";
import { type ListingRepair, mapListingToRepair } from "./listing-repair.ts";

describe("mapListingToRepair", () => {
  it.each<{ readonly listing: CheckSettingsListing; readonly expected: ListingRepair }>([
    { listing: "unlisted", expected: "list-the-check" },
    { listing: "not-run", expected: "run-the-check" },
    { listing: "not-adopted", expected: "run-the-check" },
  ])("repairs a check that is $listing with $expected", ({ listing, expected }) => {
    const repair = mapListingToRepair({ listing });

    expect(repair).toBe(expected);
  });
});
