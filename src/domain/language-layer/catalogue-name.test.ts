import { describe, expect, it } from "vitest";

import { createCatalogueName, isCatalogueName } from "./catalogue-name.ts";

describe("catalogue names", () => {
  it("builds a catalogue name from a lowercase dash-separated literal", () => {
    const name = createCatalogueName("class-keyword");

    expect(name).toEqual({ outcome: "ok", value: "class-keyword" });
  });

  it.each(["../class-keyword", "ClassKeyword", "class--keyword", "class-keyword/"])(
    "refuses %s as a folder segment",
    (name) => {
      const recognised = isCatalogueName(name);

      expect(recognised).toBe(false);
    },
  );
});
