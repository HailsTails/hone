import { describe, expect, it } from "vitest";

import { mapImportRefusalToDetail } from "./import-refusal.ts";

describe("mapImportRefusalToDetail", () => {
  it("prints a different detail for each reason and each kind of record", () => {
    const notListing = {
      kind: "source-not-listing",
      source: "old/cd-2.json#3",
      file: "src/held.ts",
      listing: "current/cd-5.json",
    } as const;

    const printed = [
      mapImportRefusalToDetail({
        refusal: { kind: "edited" },
        importedKind: "authorised-location",
      }),
      mapImportRefusalToDetail({ refusal: { kind: "edited" }, importedKind: "file-carve-out" }),
      mapImportRefusalToDetail({ refusal: notListing, importedKind: "authorised-location" }),
      mapImportRefusalToDetail({ refusal: notListing, importedKind: "file-carve-out" }),
    ];

    expect(new Set(printed).size).toBe(4);
    expect(printed).toEqual([
      expect.stringMatching(/^[^:]+: .*\bwhyChain\b/u),
      expect.stringMatching(/^[^:]+: .*\bwhyChain\b/u),
      expect.stringMatching(
        / old\/cd-2\.json#3 .* src\/held\.ts .* current\/cd-5\.json\b.*\bwhyChain\b/u,
      ),
      expect.stringMatching(
        / old\/cd-2\.json#3 .* src\/held\.ts .* current\/cd-5\.json\b.*\bwhyChain\b/u,
      ),
    ]);
  });
});
