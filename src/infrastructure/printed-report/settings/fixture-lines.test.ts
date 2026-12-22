import { describe, expect, it } from "vitest";

import { mapRemovedFixtureToLine } from "./fixture-lines.ts";

describe("mapRemovedFixtureToLine", () => {
  it("names the fixtures entry prune-debt removed", () => {
    const fixture = "test-data";

    const line = mapRemovedFixtureToLine({ fixture });

    expect(line).toEqual(
      expect.stringMatching(/^hone\.config\.json fixtures test-data removed\b/u),
    );
  });
});
