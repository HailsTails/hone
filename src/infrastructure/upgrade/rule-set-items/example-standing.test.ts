import { describe, expect, it } from "vitest";

import {
  type ExampleSection,
  type ExampleStanding,
  type ItemFile,
  mapExampleToStanding,
} from "./example-standing.ts";

describe("mapExampleToStanding", () => {
  it.each<{
    readonly name: string;
    readonly section: ExampleSection;
    readonly held: readonly ItemFile[];
    readonly expected: ExampleStanding;
  }>([
    {
      name: "has no file of its own yet",
      section: "on-the-page",
      held: [{ path: "typescript/recipes/seam/other.md", text: "# Other\n" }],
      expected: "to-write",
    },
    {
      name: "had its page written by an upgrade that stopped before its facts",
      section: "on-the-page",
      held: [{ path: "typescript/recipes/seam/an-else.md", text: "# An else\n" }],
      expected: "to-write",
    },
    {
      name: "had both files written by an upgrade that stopped before the recipe",
      section: "on-the-page",
      held: [
        { path: "typescript/recipes/seam/an-else.md", text: "# An else\n" },
        { path: "typescript/recipes/seam/an-else.json", text: "{}\n" },
      ],
      expected: "written",
    },
    {
      name: "had both files written and its section taken off the recipe's page",
      section: "absent",
      held: [
        { path: "typescript/recipes/seam/an-else.md", text: "# An else\n\nReturn first.\n" },
        { path: "typescript/recipes/seam/an-else.json", text: "{}\n" },
      ],
      expected: "written",
    },
    {
      name: "has a page of other text while the recipe still holds its section",
      section: "on-the-page",
      held: [
        { path: "typescript/recipes/seam/an-else.md", text: "# Another\n" },
        { path: "typescript/recipes/seam/an-else.json", text: "{}\n" },
      ],
      expected: "clashing",
    },
    {
      name: "has a page of other text and no facts",
      section: "absent",
      held: [{ path: "typescript/recipes/seam/an-else.md", text: "# Another\n" }],
      expected: "clashing",
    },
    {
      name: "has facts that answer something else",
      section: "absent",
      held: [
        { path: "typescript/recipes/seam/an-else.md", text: "# An else\n" },
        { path: "typescript/recipes/seam/an-else.json", text: '{ "answers": [] }\n' },
      ],
      expected: "clashing",
    },
  ])("is $expected when the example $name", ({ section, held, expected }) => {
    const files = [
      { path: "typescript/recipes/seam/an-else.md", text: "# An else\n" },
      { path: "typescript/recipes/seam/an-else.json", text: "{}\n" },
    ];

    const standing = mapExampleToStanding({ files, section, held });

    expect(standing).toBe(expected);
  });
});
