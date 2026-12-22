import { describe, expect, it } from "vitest";

import { mapPageToBlocks, type PageBlocks } from "./page-blocks.ts";

type PageRow = {
  readonly name: string;
  readonly text: string;
  readonly expected: PageBlocks;
};

describe("mapPageToBlocks", () => {
  it.each<PageRow>([
    {
      name: "the first block as the before block and each later one as an after block",
      text: "# A short-circuit\n\n```ts\na && b;\n```\nAssert it:\n\n```ts\nassert(a);\n```\n\n```ts\nassert.isDefined(a);\n```\n",
      expected: { before: "a && b;\n", after: ["assert(a);\n", "assert.isDefined(a);\n"] },
    },
    {
      name: "no block where the page shows none",
      text: "# Merging objects\n\nWrite the object out.\n",
      expected: { before: undefined, after: [] },
    },
    {
      name: "a block with Windows line ends",
      text: "# A ternary\r\n\r\n```ts\r\na ? b : c;\r\n```\r\n",
      expected: { before: "a ? b : c;\n", after: [] },
    },
  ])("reads $name", ({ text, expected }) => {
    const blocks = mapPageToBlocks({ text });

    expect(blocks).toEqual(expected);
  });
});
