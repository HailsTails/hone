import { describe, expect, it } from "vitest";

import { isVersionOneLoadFailure } from "./version-one-load-failure.ts";

describe("isVersionOneLoadFailure", () => {
  it("holds for a failure only version 1's settings can have", () => {
    const isVersionOne = isVersionOneLoadFailure({ kind: "unknown-clause" });

    expect(isVersionOne).toBe(true);
  });

  it.each(["file-unreadable", "engine-failed", "toString"])("does not hold for %s", (kind) => {
    const isVersionOne = isVersionOneLoadFailure({ kind });

    expect(isVersionOne).toBe(false);
  });
});
