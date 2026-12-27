import { describe, expect, it, vi } from "vitest";

import { mappedOutcome } from "./checks-outcomes.ts";

describe("mappedOutcome", () => {
  it("gives the value of an ok outcome as mapped", () => {
    const map = vi.fn<(count: number) => string>().mockReturnValue("mapped");

    const mapped = mappedOutcome({ outcome: { outcome: "ok", value: 2 }, map });

    expect(mapped).toEqual({ outcome: "ok", value: "mapped" });
    expect(map.mock.calls).toEqual([[2]]);
  });

  it("gives a failed outcome as it is, mapping nothing", () => {
    const map = vi.fn<(count: number) => string>();

    const mapped = mappedOutcome({
      outcome: {
        outcome: "failed",
        error: { kind: "tool-failed", detail: { kind: "unconverted", text: "stopped" } },
      },
      map,
    });

    expect(mapped).toEqual({
      outcome: "failed",
      error: { kind: "tool-failed", detail: { kind: "unconverted", text: "stopped" } },
    });
    expect(map.mock.calls).toEqual([]);
  });
});
