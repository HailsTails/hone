import { describe, expect, it } from "vitest";

import type { FieldRefused } from "../../../domain/report/field-refused.ts";
import type { SplitRecipe } from "../../content-files/item-folders/found-item.ts";
import type { ItemTexts } from "../../content-files/item-folders/item-text.ts";
import { mapPageToUnmatched, mapRecipeToSplit, type UnmatchedExamples } from "./split-recipe.ts";

type SplitRow = {
  readonly name: string;
  readonly recipe: ItemTexts;
  readonly expected: SplitRecipe;
};

describe("mapRecipeToSplit", () => {
  it.each<SplitRow>([
    {
      name: "each example into its title, its section and its answers, in the facts' order, leaving the recipe the rest",
      recipe: {
        page: "# Guard clauses\n\nReturn early.\n\n## Examples\n\n### An else\n```ts\na;\n```\n\nReturn first:\n\n### A nested else\n```ts\nb;\n```\n\n## Notes\n\n### An else\n\nKept.\n",
        facts:
          '{ "standing": "accepted", "examples": [{ "anchor": "a-nested-else", "answers": [{ "check": "a#b", "form": "c" }, { "check": "a#d", "form": "e" }] }, { "anchor": "an-else", "answers": [{ "check": "a#b", "form": "f" }] }], "serves": [] }',
      },
      expected: {
        recipe: {
          page: "# Guard clauses\n\nReturn early.\n\n## Notes\n\n### An else\n\nKept.\n",
          facts: '{\n  "standing": "accepted",\n  "serves": []\n}\n',
        },
        examples: [
          {
            name: "a-nested-else",
            page: "# A nested else\n\n```ts\nb;\n```\n",
            facts:
              '{\n  "answers": [\n    {\n      "check": "a#b",\n      "form": "c"\n    },\n    {\n      "check": "a#d",\n      "form": "e"\n    }\n  ]\n}\n',
          },
          {
            name: "an-else",
            page: "# An else\n\n```ts\na;\n```\n\nReturn first:\n",
            facts:
              '{\n  "answers": [\n    {\n      "check": "a#b",\n      "form": "f"\n    }\n  ]\n}\n',
          },
        ],
      },
    },
    {
      name: "an example whose section holds heading lines in a code block, keeping the block whole",
      recipe: {
        page: "# A\n\n## Examples\n\n### An else\n```md\n## Examples\n### An else\n# A\n```\nAfter.\n",
        facts:
          '{ "examples": [{ "anchor": "an-else", "answers": [{ "check": "a#b", "form": "c" }] }] }',
      },
      expected: {
        recipe: { page: "# A\n", facts: "{}\n" },
        examples: [
          {
            name: "an-else",
            page: "# An else\n\n```md\n## Examples\n### An else\n# A\n```\nAfter.\n",
            facts:
              '{\n  "answers": [\n    {\n      "check": "a#b",\n      "form": "c"\n    }\n  ]\n}\n',
          },
        ],
      },
    },
    {
      name: "a page with Windows line ends, leaving what introduces the examples, a section no example names and a second section of one title",
      recipe: {
        page: "# A\r\n\r\n## Examples\r\n\r\nIn short:\r\n\r\n### An else\r\nFirst.\r\n\r\n### Unnamed\r\nLeft.\r\n\r\n### An else\r\nSecond.\r\n",
        facts:
          '{ "examples": [{ "anchor": "an-else", "answers": [{ "check": "a#b", "form": "c" }] }] }',
      },
      expected: {
        recipe: {
          page: "# A\n\n## Examples\n\nIn short:\n\n### Unnamed\nLeft.\n\n### An else\nSecond.\n",
          facts: "{}\n",
        },
        examples: [
          {
            name: "an-else",
            page: "# An else\n\nFirst.\n",
            facts:
              '{\n  "answers": [\n    {\n      "check": "a#b",\n      "form": "c"\n    }\n  ]\n}\n',
          },
        ],
      },
    },
    {
      name: "an introduction and a section that each start with an indented code block, keeping the indent",
      recipe: {
        page: "# A\n\n## Examples\n\n    npm run a\n\n### An else\n\n    if (a) return;\n    b();\n",
        facts:
          '{ "examples": [{ "anchor": "an-else", "answers": [{ "check": "a#b", "form": "c" }] }] }',
      },
      expected: {
        recipe: { page: "# A\n\n## Examples\n\n    npm run a\n", facts: "{}\n" },
        examples: [
          {
            name: "an-else",
            page: "# An else\n\n    if (a) return;\n    b();\n",
            facts:
              '{\n  "answers": [\n    {\n      "check": "a#b",\n      "form": "c"\n    }\n  ]\n}\n',
          },
        ],
      },
    },
    {
      name: "an example the page has no section for, titled by its anchor",
      recipe: {
        page: "# A\n",
        facts:
          '{ "examples": [{ "anchor": "an-else", "answers": [{ "check": "a#b", "form": "c" }] }] }',
      },
      expected: {
        recipe: { page: "# A\n", facts: "{}\n" },
        examples: [
          {
            name: "an-else",
            page: "# an-else\n",
            facts:
              '{\n  "answers": [\n    {\n      "check": "a#b",\n      "form": "c"\n    }\n  ]\n}\n',
          },
        ],
      },
    },
  ])("splits $name", ({ recipe, expected }) => {
    const split = mapRecipeToSplit(recipe);

    expect(split).toEqual({ outcome: "ok", value: expected });
  });

  it.each<{ readonly name: string; readonly facts: string }>([
    { name: "facts that name no example", facts: '{"standing":"accepted"}' },
    { name: "facts that are not JSON, which the reader refuses", facts: "{" },
  ])("leaves a recipe as it was found on $name", ({ facts }) => {
    const recipe = { page: "# A\n\n## Examples\n\n### An else\n", facts };

    const split = mapRecipeToSplit(recipe);

    expect(split).toEqual({ outcome: "ok", value: { recipe, examples: [] } });
  });

  it.each<{ readonly name: string; readonly facts: string; readonly field: FieldRefused }>([
    {
      name: "an anchor that is no name",
      facts:
        '{ "examples": [{ "anchor": "An else", "answers": [{ "check": "a#b", "form": "c" }] }] }',
      field: {
        kind: "field-refused",
        path: ["examples", 0, "anchor"],
        refusal: { kind: "text-misformed", form: "catalogue-name" },
      },
    },
    {
      name: "an answer that is no check address",
      facts:
        '{ "examples": [{ "anchor": "an-else", "answers": [{ "check": "a", "form": "c" }] }] }',
      field: {
        kind: "field-refused",
        path: ["examples", 0, "answers", 0, "check"],
        refusal: { kind: "text-misformed", form: "check-address" },
      },
    },
  ])("refuses an example with $name, naming where", ({ facts, field }) => {
    const split = mapRecipeToSplit({ page: "# A\n", facts });

    expect(split).toEqual({ outcome: "failed", error: [field] });
  });
});

describe("mapPageToUnmatched", () => {
  it.each<{
    readonly name: string;
    readonly page: string;
    readonly expected: UnmatchedExamples;
  }>([
    {
      name: "nothing when each example has its heading",
      page: "# A\n\n## Examples\n\n### An else\n\n## Notes\n\n### Other\n",
      expected: { examples: [], headings: [] },
    },
    {
      name: "the example and the heading that was edited away from it",
      page: "# A\n\n## Examples\n\n### An else (edited)\n",
      expected: { examples: ["an-else"], headings: ["An else (edited)"] },
    },
  ])("gives $name", ({ page, expected }) => {
    const unmatched = mapPageToUnmatched({ page, examples: ["an-else"] });

    expect(unmatched).toEqual(expected);
  });
});
