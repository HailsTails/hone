import { describe, expect, it } from "vitest";

import type { ItemFiles } from "../../content-files/item-folders/item-identity.ts";
import { createItemFiles, mapRecipeToFiles } from "./recipe-files.ts";

const FILES: ItemFiles = {
  identity: { kind: "recipe", name: "seam", within: undefined },
  page: "typescript/recipes/seam.md",
  facts: "typescript/recipes/seam.json",
  factsFile: "present",
};

describe("createItemFiles", () => {
  it("places an item's facts beside its page", () => {
    const files = createItemFiles({
      page: "cases/a.md",
      texts: { page: "# A\n", facts: "{}\n" },
    });

    expect(files).toEqual([
      { path: "cases/a.md", text: "# A\n" },
      { path: "cases/a.json", text: "{}\n" },
    ]);
  });
});

describe("mapRecipeToFiles", () => {
  it("writes each example in the recipe's folder before the recipe that held it, with the links of each page following the move", () => {
    const texts = {
      page: "# Seam\n\nAs in [the else](#an-else).\n\n## Examples\n\n### An else\n\nSee [notes](#notes).\n\n## Notes\n",
      facts:
        '{ "examples": [{ "anchor": "an-else", "answers": [{ "check": "a#b", "form": "c" }] }] }',
    };

    const files = mapRecipeToFiles({ files: FILES, texts, pages: [FILES.page] });

    expect(files).toEqual({
      outcome: "ok",
      value: [
        {
          path: "typescript/recipes/seam/an-else.md",
          text: "# An else\n\nSee [notes](../seam.md#notes).\n",
        },
        {
          path: "typescript/recipes/seam/an-else.json",
          text: '{\n  "answers": [\n    {\n      "check": "a#b",\n      "form": "c"\n    }\n  ]\n}\n',
        },
        {
          path: "typescript/recipes/seam.md",
          text: "# Seam\n\nAs in [the else](seam/an-else.md).\n\n## Notes\n",
        },
        { path: "typescript/recipes/seam.json", text: "{}\n" },
      ],
    });
  });

  it("writes nothing for a recipe that names no example", () => {
    const texts = { page: "# Seam\n", facts: "{}" };

    const files = mapRecipeToFiles({ files: FILES, texts, pages: [] });

    expect(files).toEqual({ outcome: "ok", value: [] });
  });

  it.each<{
    readonly name: string;
    readonly facts: string;
    readonly pages: readonly string[];
    readonly refusal: string;
  }>([
    {
      name: "an example that already has a page of its own, so no page is written over",
      facts:
        '{ "examples": [{ "anchor": "an-else", "answers": [{ "check": "a#b", "form": "c" }] }] }',
      pages: ["typescript/recipes/seam/an-else.md"],
      refusal: "holds the example an-else, which typescript/recipes/seam/an-else.md already holds",
    },
    {
      name: "an example held twice, so neither one's answers are lost",
      facts:
        '{ "examples": [{ "anchor": "an-else", "answers": [{ "check": "a#b", "form": "c" }] }, { "anchor": "an-else", "answers": [{ "check": "a#b", "form": "d" }] }] }',
      pages: [],
      refusal: "holds the example an-else twice",
    },
    {
      name: "an example the split refuses",
      facts: '{ "examples": [{ "anchor": "an-else", "answers": [] }] }',
      pages: [],
      refusal: "✖ Too small: expected array to have >=1 items\n  → at examples[0].answers",
    },
  ])("refuses $name, naming the recipe's facts", ({ facts, pages, refusal }) => {
    const files = mapRecipeToFiles({ files: FILES, texts: { page: "# Seam\n", facts }, pages });

    expect(files).toEqual({
      outcome: "failed",
      error: { path: "typescript/recipes/seam.json", refusal },
    });
  });
});
