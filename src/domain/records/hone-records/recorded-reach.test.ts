import { describe, expect, it } from "vitest";

import { mapTextToRecordedReach } from "./recorded-reach.ts";

describe("mapTextToRecordedReach", () => {
  it.each([
    {
      text: "claimed-type",
      reach: { reaches: "whole-symptom", symptom: "claimed-type" },
    },
    {
      text: "claimed-type#cast-expressions",
      reach: { reaches: "one-check", symptom: "claimed-type", check: "cast-expressions" },
    },
  ])("reads $text", ({ text, reach }) => {
    const read = mapTextToRecordedReach({ text });

    expect(read).toEqual(reach);
  });

  it.each(["claimed-type#", "#cast-expressions", "claimed-type#a#b", "Claimed-Type", ""])(
    "reads nothing from %j",
    (text) => {
      const read = mapTextToRecordedReach({ text });

      expect(read).toBeUndefined();
    },
  );
});
