import { describe, expect, it } from "vitest";

import type { ItemFault } from "../../../domain/language-layer/item-fault.ts";
import type { ItemFiles } from "../../content-files/item-folders/item-identity.ts";
import type { ItemFile } from "./example-standing.ts";
import {
  createItemFiles,
  createRecipeFolder,
  type FactsPlace,
  mapRecipeToFiles,
} from "./recipe-files.ts";

const FILES: ItemFiles = {
  identity: { kind: "recipe", name: "seam" },
  page: "typescript/recipes/seam.md",
  facts: "typescript/recipes/seam.json",
  factsFile: "present",
};

describe("createItemFiles", () => {
  it.each<{
    readonly factsPlace: FactsPlace;
    readonly order: string;
    readonly expected: readonly ItemFile[];
  }>([
    {
      factsPlace: "beside-the-page",
      order: "the page first, so no facts file stands without one",
      expected: [
        { path: "cases/a.md", text: "# A\n" },
        { path: "cases/a.json", text: "{}\n" },
      ],
    },
    {
      factsPlace: "in-the-page",
      order: "the page last, so its facts are kept elsewhere before they leave it",
      expected: [
        { path: "cases/a.json", text: "{}\n" },
        { path: "cases/a.md", text: "# A\n" },
      ],
    },
  ])("for facts found $factsPlace, places $order", ({ factsPlace, expected }) => {
    const texts = { page: "# A\n", facts: "{}\n" };

    const files = createItemFiles({ page: "cases/a.md", texts, factsPlace });

    expect(files).toEqual(expected);
  });
});

describe("createRecipeFolder", () => {
  it("is the folder named after the recipe, beside its page", () => {
    const recipePage = "typescript/recipes/seam.md";

    const folder = createRecipeFolder({ recipePage });

    expect(folder).toBe("typescript/recipes/seam/");
  });
});

describe("mapRecipeToFiles", () => {
  it("writes each example in the recipe's folder before the recipe that held it, with the links of each page following the move", () => {
    const texts = {
      page: "# Seam\n\nAs in [the else](#an-else).\n\n## Examples\n\n### An else\n\nSee [notes](#notes).\n\n## Notes\n",
      facts:
        '{ "examples": [{ "anchor": "an-else", "answers": [{ "check": "a#b", "form": "c" }] }] }',
    };

    const files = mapRecipeToFiles({
      files: FILES,
      texts,
      factsPlace: "beside-the-page",
      held: [],
    });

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

    const files = mapRecipeToFiles({
      files: FILES,
      texts,
      factsPlace: "beside-the-page",
      held: [],
    });

    expect(files).toEqual({ outcome: "ok", value: [] });
  });

  it("writes the page of a recipe that holds its facts in it last", () => {
    const texts = {
      page: "# Seam\n",
      facts:
        '{ "examples": [{ "anchor": "an-else", "answers": [{ "check": "a#b", "form": "c" }] }] }',
    };

    const files = mapRecipeToFiles({ files: FILES, texts, factsPlace: "in-the-page", held: [] });

    expect(files).toEqual({
      outcome: "ok",
      value: [
        { path: "typescript/recipes/seam/an-else.md", text: "# an-else\n" },
        {
          path: "typescript/recipes/seam/an-else.json",
          text: '{\n  "answers": [\n    {\n      "check": "a#b",\n      "form": "c"\n    }\n  ]\n}\n',
        },
        { path: "typescript/recipes/seam.json", text: "{}\n" },
        { path: "typescript/recipes/seam.md", text: "# Seam\n" },
      ],
    });
  });

  it("writes only what is left when an earlier upgrade stopped after the recipe's page", () => {
    const texts = {
      page: "# Seam\n\nAs in [the else](seam/an-else.md).\n\n## Examples\n\n### Unnamed\n",
      facts:
        '{ "examples": [{ "anchor": "an-else", "answers": [{ "check": "a#b", "form": "c" }] }] }',
    };
    const held = [
      { path: "typescript/recipes/seam/an-else.md", text: "# An else\n\nReturn first.\n" },
      {
        path: "typescript/recipes/seam/an-else.json",
        text: '{\n  "answers": [\n    {\n      "check": "a#b",\n      "form": "c"\n    }\n  ]\n}\n',
      },
    ];

    const files = mapRecipeToFiles({ files: FILES, texts, factsPlace: "beside-the-page", held });

    expect(files).toEqual({
      outcome: "ok",
      value: [
        { path: "typescript/recipes/seam.md", text: texts.page },
        { path: "typescript/recipes/seam.json", text: "{}\n" },
      ],
    });
  });

  it.each<{
    readonly name: string;
    readonly page: string;
    readonly facts: string;
    readonly factsPlace: FactsPlace;
    readonly held: readonly ItemFile[];
    readonly path: string;
    readonly fault: ItemFault;
  }>([
    {
      name: "an example whose own page holds other text, so no page is written over",
      page: "# Seam\n",
      facts:
        '{ "examples": [{ "anchor": "an-else", "answers": [{ "check": "a#b", "form": "c" }] }] }',
      factsPlace: "beside-the-page",
      held: [{ path: "typescript/recipes/seam/an-else.md", text: "# Another\n" }],
      path: "typescript/recipes/seam.json",
      fault: {
        kind: "example-page-differs",
        example: "an-else",
        page: "typescript/recipes/seam/an-else.md",
      },
    },
    {
      name: "an example whose heading was edited, so its text is not left behind",
      page: "# Seam\n\n## Examples\n\n### An else (edited)\n\nReturn first.\n",
      facts:
        '{ "examples": [{ "anchor": "an-else", "answers": [{ "check": "a#b", "form": "c" }] }] }',
      factsPlace: "beside-the-page",
      held: [],
      path: "typescript/recipes/seam.md",
      fault: { kind: "example-heading-differs", example: "an-else", heading: "An else (edited)" },
    },
    {
      name: "an example held twice, so neither one's answers are lost",
      page: "# Seam\n",
      facts:
        '{ "examples": [{ "anchor": "an-else", "answers": [{ "check": "a#b", "form": "c" }] }, { "anchor": "an-else", "answers": [{ "check": "a#b", "form": "d" }] }] }',
      factsPlace: "beside-the-page",
      held: [],
      path: "typescript/recipes/seam.json",
      fault: { kind: "example-held-twice", example: "an-else" },
    },
    {
      name: "an example the split refuses",
      page: "# Seam\n",
      facts: '{ "examples": [{ "anchor": "an-else", "answers": [] }] }',
      factsPlace: "beside-the-page",
      held: [],
      path: "typescript/recipes/seam.json",
      fault: {
        kind: "facts-refused",
        fields: [
          {
            kind: "field-refused",
            path: ["examples", 0, "answers"],
            refusal: { kind: "list-too-short", minimum: 1 },
          },
        ],
      },
    },
    {
      name: "an example the split refuses in facts the page itself holds",
      page: "# Seam\n",
      facts: '{ "examples": [{ "anchor": "an-else", "answers": [] }] }',
      factsPlace: "in-the-page",
      held: [],
      path: "typescript/recipes/seam.md",
      fault: {
        kind: "facts-refused",
        fields: [
          {
            kind: "field-refused",
            path: ["examples", 0, "answers"],
            refusal: { kind: "list-too-short", minimum: 1 },
          },
        ],
      },
    },
  ])("refuses $name", ({ page, facts, factsPlace, held, path, fault }) => {
    const texts = { page, facts };

    const files = mapRecipeToFiles({ files: FILES, texts, factsPlace, held });

    expect(files).toEqual({
      outcome: "failed",
      error: { path, detail: { kind: "item", fault } },
    });
  });
});
