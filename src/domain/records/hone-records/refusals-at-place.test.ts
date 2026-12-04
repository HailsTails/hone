import { describe, expect, it } from "vitest";

import { repoPathOf } from "../../repository/repo-path-of.ts";
import type { RefusedRecord } from "./hone-record.ts";
import { mapRefusedToRefusalsAt } from "./refusals-at-place.ts";

describe("mapRefusedToRefusalsAt", () => {
  it("gives the refusals of the record at the place, and none of a record elsewhere", () => {
    const refused: readonly RefusedRecord[] = [
      {
        place: {
          file: repoPathOf("hone-records/authorised-locations/claimed-type.json"),
          index: 1,
        },
        refusals: [{ kind: "unknown-symptom", symptom: "no-such-symptom" }],
      },
      {
        place: {
          file: repoPathOf("hone-records/authorised-locations/claimed-type.json"),
          index: 0,
        },
        refusals: [{ kind: "carried-changed-since-base" }],
      },
      {
        place: { file: repoPathOf("hone-records/debt/claimed-type.json"), index: 1 },
        refusals: [{ kind: "carried-changed-since-base" }],
      },
    ];

    const refusals = mapRefusedToRefusalsAt({
      refused,
      place: { file: repoPathOf("hone-records/authorised-locations/claimed-type.json"), index: 1 },
    });

    expect(refusals).toEqual([{ kind: "unknown-symptom", symptom: "no-such-symptom" }]);
  });
});
