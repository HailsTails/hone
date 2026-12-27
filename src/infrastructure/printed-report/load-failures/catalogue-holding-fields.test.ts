import { describe, expect, it } from "vitest";

import { mapRepeatToFields, mapUnheldNameToFields } from "./catalogue-holding-fields.ts";

describe("mapRepeatToFields", () => {
  it("names the holder, then what it holds", () => {
    const fields = mapRepeatToFields({ holder: "the shelf holds", held: "a-red-book" });

    expect(fields).toEqual(["the shelf holds", "a-red-book", expect.any(String)]);
  });
});

describe("mapUnheldNameToFields", () => {
  it("names the holder, then the name it gives", () => {
    const fields = mapUnheldNameToFields({ holder: "the shelf names", name: "a-red-book" });

    expect(fields).toEqual([expect.stringMatching(/^the shelf names a-red-book\b/u)]);
  });
});
