import { describe, expect, it } from "vitest";

import { EVIDENCE_FIELDS } from "../../domain/records/discipline-exceptions/exception-baseline.ts";
import { mapImportRefusalToDetail } from "./import-refusal.ts";

describe("mapImportRefusalToDetail", () => {
  it("names only the why-chain field as the way out for an edited authorised location", () => {
    const detail = mapImportRefusalToDetail({
      refusal: { kind: "edited" },
      importedKind: "authorised-location",
    });

    expect(detail).toContain(EVIDENCE_FIELDS.whyChain);
    expect(detail).not.toContain(EVIDENCE_FIELDS.provenance);
  });

  it("names the why-chain and provenance fields as the ways out for an edited file carve-out", () => {
    const detail = mapImportRefusalToDetail({
      refusal: { kind: "edited" },
      importedKind: "file-carve-out",
    });

    expect(detail).toContain(EVIDENCE_FIELDS.whyChain);
    expect(detail).toContain(EVIDENCE_FIELDS.provenance);
  });

  it("names the source, the file and the listing of a source that does not list the file, and gives each kind its own way out", () => {
    const refusal = {
      kind: "source-not-listing",
      source: "old/cd-2.json#3",
      file: "src/held.ts",
      listing: "current/cd-5.json",
    } as const;

    const location = mapImportRefusalToDetail({ refusal, importedKind: "authorised-location" });
    const carveOut = mapImportRefusalToDetail({ refusal, importedKind: "file-carve-out" });

    const named =
      / provenance\b.* old\/cd-2\.json#3 .* src\/held\.ts .* current\/cd-5\.json\b.*\bwhyChain\b/u;
    expect(location).toMatch(named);
    expect(carveOut).toMatch(named);
    expect(location).not.toEqual(carveOut);
  });
});
