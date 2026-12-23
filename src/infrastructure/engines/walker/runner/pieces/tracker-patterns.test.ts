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
  settingValues: { trackerPatterns: { kind: "pattern-list", value: [/^\(OPS-\d+\)$/] } },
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
          {
            ...BINDING,
            edition: firstEdition.value,
            settingValues: { trackerPatterns: { kind: "pattern-list", value: [/.*/] } },
          },
        ],
      });
      assert(trackedChecks.outcome === "ok");
      const [tracked] = trackedChecks.value;
      assert(tracked !== undefined);

      const tracking = trackingAtStart({ text, tracked });

      expect(tracking).toBe("untracked");
    },
  );

  it("refuses a binding whose trackerPatterns is not a pattern list", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const bindings: readonly CheckBinding[] = [
      {
        ...BINDING,
        edition: firstEdition.value,
        settingValues: { trackerPatterns: { kind: "text-list", value: ["("] } },
      },
    ];

    const trackedChecks = trackedChecksOf({ bindings });

    expect(trackedChecks).toEqual({
      outcome: "failed",
      error: {
        kind: "setting-undeclared",
        pieceRoot: "/repo/pieces/directive-pointers",
        check: "untracked-escape#directive-pointers",
        settingKind: "pattern-list",
        setting: "trackerPatterns",
      },
    });
  });
});
