import { describe, expect, it } from "vitest";

import { mapRefusedFieldsToLines, mapTextsToLines } from "./refused-fields-text.ts";

describe("mapTextsToLines", () => {
  it("gives each text a marked line of its own, in order", () => {
    const lines = mapTextsToLines({ texts: ["first", "second"] });

    expect(lines).toBe("✖ first\n✖ second");
  });
});

describe("mapRefusedFieldsToLines", () => {
  it("gives each refused field a line of its own, named by its path, or by the whole it is", () => {
    const lines = mapRefusedFieldsToLines({
      whole: "the module",
      fields: [
        { kind: "field-refused", path: ["rules", 4], refusal: { kind: "missing" } },
        { kind: "field-refused", path: [], refusal: { kind: "missing" } },
      ],
    });

    expect(lines).toMatch(/^✖ rules\.4\b[^\n]*\n✖ the module\b[^\n]*$/u);
  });
});
