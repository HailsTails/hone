import { describe, expect, it } from "vitest";

import { mapCheckNamedTwiceToFields } from "./check-named-twice-fields.ts";

describe("mapCheckNamedTwiceToFields", () => {
  it("starts with the check", () => {
    const fields = mapCheckNamedTwiceToFields({ failure: { check: "loop-keyword#loops" } });

    expect(fields).toEqual(["loop-keyword#loops", expect.any(String)]);
  });
});
