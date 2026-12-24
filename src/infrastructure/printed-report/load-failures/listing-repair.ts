import type { CheckSettingsListing } from "../../../domain/settings/check-choices.ts";

export type ListingRepair = "list-the-check" | "run-the-check";

const LISTING_REPAIRS: { readonly [Listing in CheckSettingsListing]: ListingRepair } = {
  unlisted: "list-the-check",
  "not-run": "run-the-check",
  "not-adopted": "run-the-check",
};

export const mapListingToRepair = (request: {
  readonly listing: CheckSettingsListing;
}): ListingRepair => LISTING_REPAIRS[request.listing];
