import { describe, expect, it, vi } from "vitest";

import { type MapRecipeToSplit, mapTextsToFoundItems } from "./found-item.ts";
import type { ItemFiles } from "./item-identity.ts";

describe("mapTextsToFoundItems", () => {
  it("finds the recipe its split leaves, then each example split from it, placed under the recipe and addressed within the recipe's page", () => {
    const files: ItemFiles = {
      identity: { kind: "recipe", name: "guard-clauses" },
      page: "typescript/recipes/guard-clauses.md",
      facts: "typescript/recipes/guard-clauses.json",
      factsFile: "present",
    };
    const mapRecipeToSplit = vi.fn<MapRecipeToSplit>().mockReturnValue({
      outcome: "ok",
      value: {
        recipe: { page: "the recipe's page", facts: "the recipe's facts" },
        examples: [{ name: "an-else", page: "the example's page", facts: "the example's facts" }],
      },
    });

    const found = mapTextsToFoundItems({
      files,
      page: "the found page",
      facts: { file: "present", text: "the found facts" },
      mapRecipeToSplit,
    });

    expect(found).toEqual({
      outcome: "ok",
      value: [
        {
          files,
          page: "the recipe's page",
          facts: { file: "present", text: "the recipe's facts" },
          source: "typescript/recipes/guard-clauses.md",
        },
        {
          files: {
            identity: { kind: "example", name: "an-else", within: "guard-clauses" },
            page: "typescript/recipes/guard-clauses.md",
            facts: "typescript/recipes/guard-clauses.json",
            factsFile: "present",
          },
          page: "the example's page",
          facts: { file: "present", text: "the example's facts" },
          source: "typescript/recipes/guard-clauses.md#an-else",
        },
      ],
    });
    expect(mapRecipeToSplit).toHaveBeenCalledExactlyOnceWith({
      page: "the found page",
      facts: "the found facts",
    });
  });

  it("refuses a recipe that does not split, naming its facts file", () => {
    const mapRecipeToSplit = vi.fn<MapRecipeToSplit>().mockReturnValue({
      outcome: "failed",
      error: [
        { kind: "field-refused", path: ["examples", 3, "anchor"], refusal: { kind: "missing" } },
      ],
    });

    const found = mapTextsToFoundItems({
      files: {
        identity: { kind: "recipe", name: "guard-clauses" },
        page: "typescript/recipes/guard-clauses.md",
        facts: "typescript/recipes/guard-clauses.json",
        factsFile: "present",
      },
      page: "# Guard clauses\n",
      facts: { file: "present", text: "{}" },
      mapRecipeToSplit,
    });

    expect(found).toEqual({
      outcome: "failed",
      error: {
        path: "typescript/recipes/guard-clauses.json",
        detail: {
          kind: "item",
          fault: {
            kind: "facts-refused",
            fields: [
              {
                kind: "field-refused",
                path: ["examples", 3, "anchor"],
                refusal: { kind: "missing" },
              },
            ],
          },
        },
      },
    });
  });

  it.each([
    {
      name: "an example with a file of its own",
      files: {
        identity: { kind: "example", name: "an-else", within: "guard-clauses" },
        page: "typescript/recipes/guard-clauses/an-else.md",
        facts: "typescript/recipes/guard-clauses/an-else.json",
        factsFile: "present",
      },
      facts: { file: "present", text: "{}" },
    },
    {
      name: "a recipe with no facts file",
      files: {
        identity: { kind: "recipe", name: "guard-clauses" },
        page: "typescript/recipes/guard-clauses.md",
        facts: "typescript/recipes/guard-clauses.json",
        factsFile: "absent",
      },
      facts: { file: "absent" },
    },
  ] as const)("finds $name as one item, without a split", ({ files, facts }) => {
    const mapRecipeToSplit = vi.fn<MapRecipeToSplit>();

    const found = mapTextsToFoundItems({ files, page: "# A page\n", facts, mapRecipeToSplit });

    expect(found).toEqual({
      outcome: "ok",
      value: [{ files, page: "# A page\n", facts, source: files.page }],
    });
    expect(mapRecipeToSplit).not.toHaveBeenCalled();
  });
});
