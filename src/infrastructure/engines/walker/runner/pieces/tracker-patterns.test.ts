import { assert, describe, expect, it } from "vitest";

import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import {
  numberedReferenceKind,
  trackedChecksOf,
  trackingAnywhere,
  trackingAtStart,
  trackingReference,
} from "./tracker-patterns.ts";

const BINDING = {
  address: "untracked-escape#directive-pointers",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/repo/pieces/directive-pointers",
  settings: { module: "comments-directives.ts" },
  checkSettings: { trackerPatterns: ["^\\(OPS-\\d+\\)$"] },
} satisfies Omit<CheckBinding, "edition">;

describe("tracker patterns", () => {
  it.each([
    { reference: "(OPS-18)", kind: "numbered" },
    { reference: "(OPS-18)(more)", kind: "other" },
    { reference: "(words)", kind: "other" },
  ])("reads $reference as $kind", ({ reference, kind }) => {
    const read = numberedReferenceKind(reference);

    expect(read).toBe(kind);
  });

  it("tracks a reference anywhere in a directive", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const trackedChecks = trackedChecksOf({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
    });
    assert(trackedChecks.outcome === "ok");
    const [tracked] = trackedChecks.value;
    assert(tracked !== undefined);

    const tracking = trackingAnywhere({ text: "directive (OPS-18)", tracked });

    expect(tracking).toBe("tracked");
  });

  it("tracks a reference at the start of a directive", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const trackedChecks = trackedChecksOf({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
    });
    assert(trackedChecks.outcome === "ok");
    const [tracked] = trackedChecks.value;
    assert(tracked !== undefined);

    const tracking = trackingAtStart({ text: "(OPS-18) follow-up detail", tracked });

    expect(tracking).toBe("tracked");
  });

  it.each([
    { reference: "(OPS-18)", tracking: "tracked" },
    { reference: "(OTHER-18)", tracking: "untracked" },
  ])("reads the reference $reference as $tracking", ({ reference, tracking }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const trackedChecks = trackedChecksOf({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
    });
    assert(trackedChecks.outcome === "ok");
    const [tracked] = trackedChecks.value;
    assert(tracked !== undefined);

    const read = trackingReference({ reference, tracked });

    expect(read).toBe(tracking);
  });

  it.each(["(legacy)", "(https://example.test/issues)"])(
    "requires a number in the directive reference %s even under a broad pattern",
    (text) => {
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const trackedChecks = trackedChecksOf({
        bindings: [
          { ...BINDING, edition: firstEdition.value, checkSettings: { trackerPatterns: [".*"] } },
        ],
      });
      assert(trackedChecks.outcome === "ok");
      const [tracked] = trackedChecks.value;
      assert(tracked !== undefined);

      const tracking = trackingAtStart({ text, tracked });

      expect(tracking).toBe("untracked");
    },
  );

  it("reports an invalid adopter pattern as a piece failure", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const bindings = [
      { ...BINDING, edition: firstEdition.value, checkSettings: { trackerPatterns: ["("] } },
    ];

    const trackedChecks = trackedChecksOf({ bindings });

    expect(trackedChecks).toMatchObject({
      outcome: "failed",
      error: { kind: "piece-invalid", pieceRoot: "/repo/pieces/directive-pointers" },
    });
  });
});
