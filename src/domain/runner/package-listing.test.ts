import { describe, expect, it } from "vitest";

import { mapSpecifierToPackageListing } from "./package-listing.ts";

describe("mapSpecifierToPackageListing", () => {
  it.each([
    { name: "the package itself", specifier: "hono", listing: "listed" },
    { name: "a nested subpath", specifier: "hono/utils/http-status", listing: "listed" },
    { name: "a scoped package", specifier: "@acme/payments", listing: "listed" },
    { name: "a scoped subpath", specifier: "@acme/payments/client", listing: "listed" },
    { name: "a longer name", specifier: "honox", listing: "unlisted" },
    { name: "a longer scoped name", specifier: "@acme/payments-client", listing: "unlisted" },
    { name: "the scope alone", specifier: "@acme", listing: "unlisted" },
    { name: "a relative module", specifier: "./hono", listing: "unlisted" },
  ])("finds $name $listing", ({ specifier, listing }) => {
    const found = mapSpecifierToPackageListing({
      specifier,
      packageNames: ["@acme/payments", "hono"],
    });

    expect(found).toBe(listing);
  });
});
