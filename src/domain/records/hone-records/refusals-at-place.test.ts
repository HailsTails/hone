import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../repository/repo-path.ts";
import type { RefusedRecord } from "./hone-record.ts";
import { mapRefusedToRefusalsAt } from "./refusals-at-place.ts";

describe("mapRefusedToRefusalsAt", () => {
  it("gives the refusals of the record at the place, and none of a record elsewhere", () => {
    const claimedTypeFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
    assert(claimedTypeFile.outcome === "ok");
    const debtClaimedTypeFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(debtClaimedTypeFile.outcome === "ok");

    const refused: readonly RefusedRecord[] = [
      {
        place: {
          file: claimedTypeFile.value,
          index: 1,
        },
        refusals: [{ kind: "unknown-symptom", symptom: "no-such-symptom" }],
      },
      {
        place: {
          file: claimedTypeFile.value,
          index: 0,
        },
        refusals: [{ kind: "carried-changed-since-base" }],
      },
      {
        place: { file: debtClaimedTypeFile.value, index: 1 },
        refusals: [{ kind: "carried-changed-since-base" }],
      },
    ];

    const refusals = mapRefusedToRefusalsAt({
      refused,
      place: { file: claimedTypeFile.value, index: 1 },
    });

    expect(refusals).toEqual([{ kind: "unknown-symptom", symptom: "no-such-symptom" }]);
  });
});
