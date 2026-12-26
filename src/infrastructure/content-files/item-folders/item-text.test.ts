import { describe, expect, it } from "vitest";

import {
  createItemFileTexts,
  mapFactsPageToItemTexts,
  mapLinesToBody,
  mapTextToItemPage,
  mapTitleToAnchor,
} from "./item-text.ts";

describe("mapLinesToBody", () => {
  it("drops the blank lines at each end and keeps every character of the lines between", () => {
    const lines = ["", "  ", "    indented", "", "    more  ", ""];

    const bodyText = mapLinesToBody({ lines });

    expect(bodyText).toBe("    indented\n\n    more  ");
  });

  it("gives nothing for blank lines alone", () => {
    const lines = ["", "  "];

    const bodyText = mapLinesToBody({ lines });

    expect(bodyText).toBe("");
  });
});

describe("mapTextToItemPage", () => {
  it("keeps the indent of prose that starts with a code block", () => {
    const text = "# Debt\n\n    indented();\n    more();\n";

    const page = mapTextToItemPage({ text });

    expect(page).toEqual({
      outcome: "ok",
      value: { title: "Debt", prose: "    indented();\n    more();" },
    });
  });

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

  it("keeps in the prose a fenced block whose fence names a file after its language", () => {
    const text = "# A missing reference\n\n```jsonc packages/web/tsconfig.json\n{}\n```\n";

    const page = mapTextToItemPage({ text });

    expect(page).toEqual({
      outcome: "ok",
      value: {
        title: "A missing reference",
        prose: "```jsonc packages/web/tsconfig.json\n{}\n```",
      },
    });
  });

  it("keeps a fenced block of another language in the prose, even one that holds a heading line", () => {
    const text = "# Debt\n\n```ts\n# not a title\nconst a = 1;\n```\n";

    const page = mapTextToItemPage({ text });

    expect(page).toEqual({
      outcome: "ok",
      value: { title: "Debt", prose: "```ts\n# not a title\nconst a = 1;\n```" },
    });
  });

  it.each([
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
  ] as const)("refuses $name", ({ text, refusal }) => {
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

describe("mapFactsPageToItemTexts", () => {
  it("keeps the title and prose on the page and moves the json block's lines, unchanged, to the facts file", () => {
    const text = '# Debt\n\n```json\n{\n  "phrase": "debt"\n}\n```\n\nWhy debt is held.\n';

    const texts = mapFactsPageToItemTexts({ text });

    expect(texts).toEqual({
      outcome: "ok",
      value: { page: "# Debt\n\nWhy debt is held.\n", facts: '{\n  "phrase": "debt"\n}\n' },
    });
  });

  it("keeps the indent of a code block that comes straight after the facts", () => {
    const text = "# Debt\n\n```json\n{}\n```\n\n    indented();\n    more();\n";

    const texts = mapFactsPageToItemTexts({ text });

    expect(texts).toEqual({
      outcome: "ok",
      value: { page: "# Debt\n\n    indented();\n    more();\n", facts: "{}\n" },
    });
  });

  it("leaves only the title on a page with no prose", () => {
    const text = "# Tests are ours\n\n```json\n{}\n```\n";

    const texts = mapFactsPageToItemTexts({ text });

    expect(texts).toEqual({
      outcome: "ok",
      value: { page: "# Tests are ours\n", facts: "{}\n" },
    });
  });

  it("moves a json block whose fence lines end in spaces, as the check reads it", () => {
    const text = '# Debt\n\n```json \n{ "phrase": "debt" }\n```  \n';

    const texts = mapFactsPageToItemTexts({ text });

    expect(texts).toEqual({
      outcome: "ok",
      value: { page: "# Debt\n", facts: '{ "phrase": "debt" }\n' },
    });
  });

  it.each([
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
  ] as const)("refuses $name", ({ text, refusal }) => {
    const texts = mapFactsPageToItemTexts({ text });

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
