import { describe, expect, it } from "vitest";

import type { ItemFiles } from "./item-identity.ts";
import { createPlacedItem } from "./placed-item.ts";

describe("createPlacedItem", () => {
  it("places the item named by its page's path, titled by its page, with the facts from its JSON file and the page's prose", () => {
    const files: ItemFiles = {
      identity: { kind: "check", name: "clock-sources", within: "a" },
      page: "typescript/symptoms/a/clock-sources.md",
      facts: "typescript/symptoms/a/clock-sources.json",
      factsFile: "present",
    };

    const prosedItem = createPlacedItem({
      files,
      page: "# Clock sources\n\nWhy.\n",
      facts: { file: "present", text: '{ "misses": "edition 1" }' },
    });

    expect(prosedItem).toEqual({
      outcome: "ok",
      value: {
        placed: {
          name: "clock-sources",
          within: "a",
          title: "Clock sources",
          item: { kind: "check", facts: { misses: "edition 1" } },
        },
        prose: "Why.",
      },
    });
  });

  it.each<{
    readonly name: string;
    readonly files: ItemFiles;
    readonly page: string;
    readonly facts:
      | { readonly file: "present"; readonly text: string }
      | { readonly file: "absent" };
    readonly path: string;
    readonly refusal: string;
  }>([
    {
      name: "a page that still holds a facts block",
      files: {
        identity: { kind: "principle", name: "a", within: undefined },
        page: "principles/a.md",
        facts: "principles/a.json",
        factsFile: "present",
      },
      page: "# A\n\n```json\n{}\n```\n",
      facts: { file: "present", text: "{}" },
      path: "principles/a.md",
      refusal: "holds a fenced json block, and its facts sit in a.json beside it",
    },
    {
      name: "a page with no facts block and no facts file beside it",
      files: {
        identity: { kind: "principle", name: "a", within: undefined },
        page: "principles/a.md",
        facts: "principles/a.json",
        factsFile: "absent",
      },
      page: "# A\n",
      facts: { file: "absent" },
      path: "principles/a.md",
      refusal: "has no a.json beside it to hold its facts",
    },
  ])("refuses $name, naming the file at fault", ({ files, page, facts, path, refusal }) => {
    const prosedItem = createPlacedItem({ files, page, facts });

    expect(prosedItem).toEqual({ outcome: "failed", error: { kind: "malformed", path, refusal } });
  });

  it("refuses facts that are not JSON, naming the JSON file and the parse failure", () => {
    const files: ItemFiles = {
      identity: { kind: "principle", name: "a", within: undefined },
      page: "principles/a.md",
      facts: "principles/a.json",
      factsFile: "present",
    };

    const prosedItem = createPlacedItem({
      files,
      page: "# A\n",
      facts: { file: "present", text: "{ nope" },
    });

    expect(prosedItem).toMatchObject({
      outcome: "failed",
      error: {
        kind: "malformed",
        path: "principles/a.json",
        refusal: expect.stringMatching(/^is not JSON: /),
      },
    });
  });

  it("refuses facts that do not fit the item's kind, naming the JSON file", () => {
    const files: ItemFiles = {
      identity: { kind: "rule", name: "a", within: undefined },
      page: "rules/a.md",
      facts: "rules/a.json",
      factsFile: "present",
    };

    const prosedItem = createPlacedItem({
      files,
      page: "# A\n",
      facts: { file: "present", text: "{}" },
    });

    expect(prosedItem).toEqual({
      outcome: "failed",
      error: {
        kind: "malformed",
        path: "rules/a.json",
        refusal:
          '✖ Invalid input: expected string, received undefined\n  → at principle\n✖ Invalid option: expected one of "accepted"|"proposed"\n  → at standing',
      },
    });
  });

  it("gives a page that holds its facts block with no facts file beside it to the upgrade, naming the page", () => {
    const files: ItemFiles = {
      identity: { kind: "principle", name: "a", within: undefined },
      page: "principles/a.md",
      facts: "principles/a.json",
      factsFile: "absent",
    };

    const prosedItem = createPlacedItem({
      files,
      page: "# A\n\n```json\n{}\n```\n",
      facts: { file: "absent" },
    });

    expect(prosedItem).toEqual({
      outcome: "failed",
      error: { kind: "facts-in-page", path: "principles/a.md" },
    });
  });
});
