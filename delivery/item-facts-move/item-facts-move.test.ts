import { describe, expect, it } from "vitest";

import { mapPageToMovedItem } from "./item-facts-move.ts";

describe("mapPageToMovedItem", () => {
  it("keeps the title and the prose on the page and moves the json block's lines, unchanged, to the facts", () => {
    const text = '# Debt\n\n```json\n{\n  "phrase": "debt"\n}\n```\n\nWhy debt is held.\n';

    const moved = mapPageToMovedItem({ text });

    expect(moved).toEqual({
      outcome: "ok",
      value: { page: "# Debt\n\nWhy debt is held.\n", facts: '{\n  "phrase": "debt"\n}\n' },
    });
  });

  it("leaves only the title on a page with no prose", () => {
    const text = "# Tests are ours\n\n```json\n{}\n```\n";

    const moved = mapPageToMovedItem({ text });

    expect(moved).toEqual({ outcome: "ok", value: { page: "# Tests are ours\n", facts: "{}\n" } });
  });

  it.each<{ readonly name: string; readonly text: string; readonly refusal: string }>([
    {
      name: "a page with no json block",
      text: "# Debt\n\nProse.\n",
      refusal: "holds no closed json block",
    },
    {
      name: "a block never closed",
      text: "# Debt\n\n```json\n{}\n",
      refusal: "holds no closed json block",
    },
    {
      name: "prose above the block",
      text: "# Debt\n\nProse.\n\n```json\n{}\n```\n",
      refusal: "holds more than a title above its json block",
    },
    {
      name: "no title above the block",
      text: "```json\n{}\n```\n",
      refusal: "holds more than a title above its json block",
    },
  ])("refuses $name", ({ text, refusal }) => {
    const moved = mapPageToMovedItem({ text });

    expect(moved).toEqual({ outcome: "failed", error: refusal });
  });
});
