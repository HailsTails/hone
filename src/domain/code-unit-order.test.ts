import { describe, expect, it } from "vitest";

import { compareCodeUnits } from "./code-unit-order.ts";

describe("compareCodeUnits", () => {
  it("puts an upper-case letter before a lower-case one, where locale order puts it after", () => {
    const order = compareCodeUnits({ left: "a", right: "B" });

    expect(order).toBe(1);
  });

  it("puts the earlier code unit first", () => {
    const order = compareCodeUnits({ left: "B", right: "a" });

    expect(order).toBe(-1);
  });

  it("finds the same text level", () => {
    const order = compareCodeUnits({ left: "rule", right: "rule" });

    expect(order).toBe(0);
  });
});
