import { describe, expect, it } from "vitest";

import { createFactsText } from "./facts-text.ts";

describe("createFactsText", () => {
  it("writes the facts as an indented JSON file that ends with a line break", () => {
    const facts = { standing: "accepted", serves: ["whole-words"] };

    const text = createFactsText({ facts });

    expect(text).toBe('{\n  "standing": "accepted",\n  "serves": [\n    "whole-words"\n  ]\n}\n');
  });
});
