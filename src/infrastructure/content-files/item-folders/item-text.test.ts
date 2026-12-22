import { describe, expect, it } from "vitest";

import {
  createItemFileTexts,
  mapFactsPageToItemFileTexts,
  mapTextToItemPage,
  mapTitleToAnchor,
  type PageRefusal,
} from "./item-text.ts";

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

  it.each<{ readonly name: string; readonly text: string; readonly refusal: PageRefusal }>([
    {
      name: "a page with no heading first",
      text: "Some prose\n",
      refusal: { kind: "malformed", detail: "does not start with a title line, # <title>" },
    },
    {
      name: "a heading with no title",
      text: "# \n\nProse.\n",
      refusal: { kind: "malformed", detail: "does not start with a title line, # <title>" },
    },
    {
      name: "a page that still holds its facts as a fenced json block",
      text: '# Debt\n\n```json\n{ "phrase": "debt" }\n```\n',
      refusal: { kind: "facts-in-page" },
    },
    {
      name: "a page whose json fence lines end in spaces",
      text: '# Debt\n\n```json \n{ "phrase": "debt" }\n```  \n',
      refusal: { kind: "facts-in-page" },
    },
    {
      name: "a block that is never closed",
      text: "# Debt\n\n```ts\nconst a = 1;\n",
      refusal: { kind: "malformed", detail: "has a fenced block that is never closed" },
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

describe("mapFactsPageToItemFileTexts", () => {
  it("keeps the title and prose on the page and moves the json block's lines, unchanged, to the facts file", () => {
    const text = '# Debt\n\n```json\n{\n  "phrase": "debt"\n}\n```\n\nWhy debt is held.\n';

    const texts = mapFactsPageToItemFileTexts({ text });

    expect(texts).toEqual({
      outcome: "ok",
      value: [
        { extension: ".md", text: "# Debt\n\nWhy debt is held.\n" },
        { extension: ".json", text: '{\n  "phrase": "debt"\n}\n' },
      ],
    });
  });

  it("leaves only the title on a page with no prose", () => {
    const text = "# Tests are ours\n\n```json\n{}\n```\n";

    const texts = mapFactsPageToItemFileTexts({ text });

    expect(texts).toEqual({
      outcome: "ok",
      value: [
        { extension: ".md", text: "# Tests are ours\n" },
        { extension: ".json", text: "{}\n" },
      ],
    });
  });

  it("moves a json block whose fence lines end in spaces, as the check reads it", () => {
    const text = '# Debt\n\n```json \n{ "phrase": "debt" }\n```  \n';

    const texts = mapFactsPageToItemFileTexts({ text });

    expect(texts).toEqual({
      outcome: "ok",
      value: [
        { extension: ".md", text: "# Debt\n" },
        { extension: ".json", text: '{ "phrase": "debt" }\n' },
      ],
    });
  });

  it.each<{ readonly name: string; readonly text: string; readonly refusal: string }>([
    {
      name: "a page with no json block",
      text: "# Debt\n\nProse.\n",
      refusal: "holds no closed json block of facts",
    },
    {
      name: "a block never closed",
      text: "# Debt\n\n```json\n{}\n",
      refusal: "holds no closed json block of facts",
    },
    {
      name: "prose above the block",
      text: "# Debt\n\nProse.\n\n```json\n{}\n```\n",
      refusal: "holds more than its title line above its json block of facts",
    },
    {
      name: "a fenced example of another language above the json block",
      text: "# Debt\n\n```ts\nconst a = 1;\n```\n\n```json\n{}\n```\n",
      refusal: "holds more than its title line above its json block of facts",
    },
    {
      name: "no title above the block",
      text: "```json\n{}\n```\n",
      refusal: "holds more than its title line above its json block of facts",
    },
  ])("refuses $name", ({ text, refusal }) => {
    const texts = mapFactsPageToItemFileTexts({ text });

    expect(texts).toEqual({ outcome: "failed", error: refusal });
  });
});

describe("mapTitleToAnchor", () => {
  it("lower-cases the title, drops punctuation and joins words with hyphens", () => {
    const anchor = mapTitleToAnchor({ title: "Fix the declaration, not the value" });

    expect(anchor).toBe("fix-the-declaration-not-the-value");
  });

  it("keeps hyphens already in the title", () => {
    const anchor = mapTitleToAnchor({ title: "Seen-to-breach reports" });

    expect(anchor).toBe("seen-to-breach-reports");
  });
});
