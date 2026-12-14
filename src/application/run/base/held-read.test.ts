import { describe, expect, it, vi } from "vitest";

import { createHeldRead } from "./held-read.ts";

describe("createHeldRead", () => {
  it("reads nothing until it is first read", () => {
    const read = vi.fn<() => string>().mockReturnValue("value");

    createHeldRead({ read });

    expect(read).not.toHaveBeenCalled();
  });

  it("reads once and gives the same value to every later read", () => {
    const read = vi.fn<() => string>().mockReturnValueOnce("first").mockReturnValueOnce("second");
    const heldRead = createHeldRead({ read });

    const values = [heldRead(), heldRead(), heldRead()];

    expect(values).toEqual(["first", "first", "first"]);
    expect(read).toHaveBeenCalledTimes(1);
  });
});
