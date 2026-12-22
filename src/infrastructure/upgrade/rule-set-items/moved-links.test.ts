import { describe, expect, it } from "vitest";

import { mapExamplePageToLinked, mapRecipePageToLinked } from "./moved-links.ts";

type LinkRow = { readonly name: string; readonly page: string; readonly expected: string };

describe("mapExamplePageToLinked", () => {
  it.each<LinkRow>([
    {
      name: "a file beside the recipe, one folder up",
      page: "See [a](guard-clauses.md) and [b](../symptoms/c.md#d).",
      expected: "See [a](../guard-clauses.md) and [b](../../symptoms/c.md#d).",
    },
    {
      name: "a link reference definition, one folder up",
      page: "[a]: guard-clauses.md",
      expected: "[a]: ../guard-clauses.md",
    },
    {
      name: "another example of the recipe, by its own page",
      page: "See [the other](#a-switch).",
      expected: "See [the other](a-switch.md).",
    },
    {
      name: "a heading left on the recipe's page, by that page",
      page: "See [the notes](#notes).",
      expected: "See [the notes](../seam.md#notes).",
    },
  ])("points a link at $name", ({ page, expected }) => {
    const linked = mapExamplePageToLinked({
      page,
      recipe: "seam",
      examples: ["an-else", "a-switch"],
    });

    expect(linked).toBe(expected);
  });

  it.each<{ readonly name: string; readonly page: string }>([
    { name: "a web address", page: "[a](https://example.com/b)" },
    { name: "an address from the site's root", page: "[a](/b.md)" },
    { name: "its own title", page: "# An else\n\n[a](#an-else)" },
    { name: "a heading it holds", page: "#### By case\n\n[a](#by-case)" },
    { name: "a code span", page: "Write `[a](b.md)` out." },
    { name: "a code block", page: "```md\n[a](b.md)\n```" },
  ])("leaves a link to or in $name as it is", ({ page }) => {
    const linked = mapExamplePageToLinked({
      page,
      recipe: "seam",
      examples: ["an-else", "a-switch"],
    });

    expect(linked).toBe(page);
  });

  it("does not take a heading in a code block for one it holds", () => {
    const page = "```md\n# Notes\n```\n[a](#notes)";

    const linked = mapExamplePageToLinked({ page, recipe: "seam", examples: [] });

    expect(linked).toBe("```md\n# Notes\n```\n[a](../seam.md#notes)");
  });
});

describe("mapRecipePageToLinked", () => {
  it("points a link at an example that moved by its own page", () => {
    const page = "As in [the else](#an-else).";

    const linked = mapRecipePageToLinked({ page, recipe: "seam", examples: ["an-else"] });

    expect(linked).toBe("As in [the else](seam/an-else.md).");
  });

  it.each<{ readonly name: string; readonly page: string }>([
    { name: "a heading that is no example", page: "[a](#notes)" },
    {
      name: "a heading still on the page under an example's name",
      page: "## An else\n[a](#an-else)",
    },
    { name: "a file whose name ends as an example's", page: "[a](xan-else)" },
  ])("leaves a link to $name as it is", ({ page }) => {
    const linked = mapRecipePageToLinked({ page, recipe: "seam", examples: ["an-else"] });

    expect(linked).toBe(page);
  });
});
