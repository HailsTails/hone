import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import type { AuthoriseOutcome } from "../ports/authorising.ts";
import { mapAuthoriseOutcomeToRecordsChange } from "./authorise-records-change.ts";

const HELD_IN = "hone-records/authorised-locations/claimed-type.json";

describe("mapAuthoriseOutcomeToRecordsChange", () => {
  it.each([
    { judged: "accepted", change: "changed" },
    { judged: "already-held", change: "unchanged" },
    { judged: "refused", change: "unchanged" },
  ] as const)("says an added location $judged leaves the records $change", ({ judged, change }) => {
    const heldIn = createRepoPath(HELD_IN);
    assert(heldIn.outcome === "ok");
    const outcomes = {
      accepted: { judged: "accepted", edit: { write: [], remove: [], removed: [] } },
      "already-held": { judged: "already-held", heldIn: heldIn.value },
      refused: { judged: "refused", refusals: [] },
    } as const;
    const outcome: AuthoriseOutcome = { intent: "add", authorising: outcomes[judged] };

    const mapped = mapAuthoriseOutcomeToRecordsChange(outcome);

    expect(mapped).toBe(change);
  });

  it("says a repointed location changes the records", () => {
    const heldIn = createRepoPath(HELD_IN);
    assert(heldIn.outcome === "ok");
    const outcome: AuthoriseOutcome = {
      intent: "repoint",
      repointing: {
        judged: "repointed",
        edit: { write: [], remove: [], removed: [] },
        place: { file: heldIn.value, index: 0 },
      },
    };

    const mapped = mapAuthoriseOutcomeToRecordsChange(outcome);

    expect(mapped).toBe("changed");
  });

  it.each([
    { repointing: { judged: "not-held" } },
    { repointing: { judged: "not-repointable", differing: [] } },
    { repointing: { judged: "refused", refusals: [] } },
  ] as const)(
    "says a repoint that is $repointing.judged leaves the records unchanged",
    ({ repointing }) => {
      const outcome: AuthoriseOutcome = { intent: "repoint", repointing };

      const mapped = mapAuthoriseOutcomeToRecordsChange(outcome);

      expect(mapped).toBe("unchanged");
    },
  );
});
