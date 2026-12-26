import { describe, expect, it, vi } from "vitest";

import type { Result } from "../result.ts";
import { everyOk } from "./every-ok.ts";

describe("everyOk", () => {
  it("gives every resolved value, in order, when each entry resolves", () => {
    const resolve = vi
      .fn<(entry: string) => Result<number, string>>()
      .mockReturnValueOnce({ outcome: "ok", value: 1 })
      .mockReturnValueOnce({ outcome: "ok", value: 2 });

    const resolution = everyOk({ entries: ["one", "two"], resolve });

    expect(resolution).toEqual({ outcome: "ok", value: [1, 2] });
  });

  it("gives an empty list for no entries", () => {
    const resolution = everyOk({
      entries: [],
      resolve: vi.fn<(entry: string) => Result<number, string>>(),
    });

    expect(resolution).toEqual({
      outcome: "ok",
      value: [],
    });
  });

  it("gives the first failure and resolves nothing after it", () => {
    const resolve = vi
      .fn<(entry: string) => Result<number, string>>()
      .mockReturnValueOnce({ outcome: "failed", error: "one is refused" })
      .mockReturnValueOnce({ outcome: "ok", value: 2 });

    const resolution = everyOk({ entries: ["one", "two"], resolve });

    expect(resolution).toEqual({
      outcome: "failed",
      error: "one is refused",
    });
    expect(resolve).toHaveBeenCalledTimes(1);
  });
});
