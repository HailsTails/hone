import { describe, expect, it } from "vitest";

import { createItemFileTexts } from "./item-file-texts.ts";

describe("createItemFileTexts", () => {
  it("writes the title as the page's heading and the facts as the JSON file beside it", () => {
    const request = { title: "Debt", facts: { phrase: "debt" } };

    const texts = createItemFileTexts(request);

    expect(texts).toEqual([
      { extension: ".md", text: "# Debt\n" },
      { extension: ".json", text: '{\n  "phrase": "debt"\n}\n' },
    ]);
  });
});
