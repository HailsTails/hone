import { describe, expect, it } from "vitest";

import { createItemFileTexts, mapTextToItemPage } from "./item-text.ts";

describe("mapTextToItemPage", () => {
  it("gives the first heading as the title and what follows it as the prose", () => {
    const text = "# Date used directly\n\nWhy this matters, which is for people.\n";

    const page = mapTextToItemPage({ text });

    expect(page).toEqual({
      outcome: "ok",
      value: { title: "Date used directly", prose: "Why this matters, which is for people." },
    });
  });

  it("reads a page with Windows line endings and no prose", () => {
    const text = "# Debt\r\n";

    const page = mapTextToItemPage({ text });

    expect(page).toEqual({ outcome: "ok", value: { title: "Debt", prose: "" } });
  });

  it("keeps a fenced block of another language in the prose, even one that holds a heading line", () => {
    const text = "# Debt\n\n```ts\n# not a title\nconst a = 1;\n```\n";

    const page = mapTextToItemPage({ text });

    expect(page).toEqual({
      outcome: "ok",
      value: { title: "Debt", prose: "```ts\n# not a title\nconst a = 1;\n```" },
    });
  });

  it.each<{ readonly name: string; readonly text: string; readonly refusal: string }>([
    {
      name: "a page with no heading first",
      text: "Some prose\n",
      refusal: "does not start with a title line, # <title>",
    },
    {
      name: "a heading with no title",
      text: "# \n\nProse.\n",
      refusal: "does not start with a title line, # <title>",
    },
    {
      name: "a page that still holds its facts as a fenced json block",
      text: '# Debt\n\n```json\n{ "phrase": "debt" }\n```\n',
      refusal: "holds a fenced json block; an item's facts sit in its .json file beside it",
    },
    {
      name: "a block that is never closed",
      text: "# Debt\n\n```ts\nconst a = 1;\n",
      refusal: "has a fenced block that is never closed",
    },
  ])("refuses $name", ({ text, refusal }) => {
    const page = mapTextToItemPage({ text });

    expect(page).toEqual({ outcome: "failed", error: refusal });
  });
});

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
