import { describe, expect, it, vi } from "vitest";

import type { Result } from "../result.ts";
import { everyOkKeyed } from "./every-ok-keyed.ts";

describe("everyOkKeyed", () => {
  it("gives each key its own resolved value when each entry resolves", () => {
    const resolve = vi
      .fn<(entry: string) => Result<number, string>>()
      .mockReturnValueOnce({ outcome: "ok", value: 1 })
      .mockReturnValueOnce({ outcome: "ok", value: 2 });

    const resolved = everyOkKeyed({ entries: { first: "one", second: "two" }, resolve });

    expect({ resolved, asked: resolve.mock.calls }).toEqual({
      resolved: { outcome: "ok", value: { first: 1, second: 2 } },
      asked: [["one"], ["two"]],
    });
  });

  it("gives an empty object for no entries", () => {
    const resolved = everyOkKeyed({
      entries: {},
      resolve: vi.fn<(entry: string) => Result<number, string>>(),
    });

    expect(resolved).toEqual({ outcome: "ok", value: {} });
  });

  it("gives the first failure and resolves nothing after it", () => {
    const resolve = vi
      .fn<(entry: string) => Result<number, string>>()
      .mockReturnValueOnce({ outcome: "failed", error: "one is refused" })
      .mockReturnValueOnce({ outcome: "ok", value: 2 });

    const resolved = everyOkKeyed({ entries: { first: "one", second: "two" }, resolve });

    expect({ resolved, asked: resolve.mock.calls }).toEqual({
      resolved: { outcome: "failed", error: "one is refused" },
      asked: [["one"]],
    });
  });
});
