import { describe, expect, it } from "vitest";

import { mapBaseToCarriedStanding } from "./carried-standing.ts";

describe("mapBaseToCarriedStanding", () => {
  it.each([
    {
      atBase: { measured: "no" },
      standing: { outcome: "ok", value: { judgement: "unjudged", cause: "base-not-measured" } },
    },
    {
      atBase: { measured: "yes", found: "same-entry" },
      standing: { outcome: "ok", value: { judgement: "established" } },
    },
    {
      atBase: { measured: "yes", found: "unmapped-same" },
      standing: { outcome: "ok", value: { judgement: "unjudged", cause: "base-entry-unmapped" } },
    },
    {
      atBase: { measured: "yes", found: "different" },
      standing: { outcome: "failed", error: [{ kind: "carried-changed-since-base" }] },
    },
  ] as const)("judges a carried entry the base shows as $atBase", ({ atBase, standing }) => {
    const judged = mapBaseToCarriedStanding(atBase);

    expect(judged).toEqual(standing);
  });
});
