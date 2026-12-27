import { describe, expect, it } from "vitest";

import { mapValuesToRepeated } from "./repeated-values.ts";

describe("mapValuesToRepeated", () => {
  it("gives each value listed more than once, once, in the order first listed", () => {
    const repeated = mapValuesToRepeated(["b", "a", "c", "a", "b", "a"]);

    expect(repeated).toEqual(["b", "a"]);
  });
});
