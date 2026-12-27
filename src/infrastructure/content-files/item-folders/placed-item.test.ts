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
          title: "Clock sources",
          item: { kind: "check", within: "a", facts: { misses: "edition 1" } },
        },
        prose: "Why.",
      },
    });
  });

  it.each([
    {
      name: "a page that still holds a facts block",
      files: {
        identity: { kind: "principle", name: "a" },
        page: "principles/a.md",
        facts: "principles/a.json",
        factsFile: "present",
      },
      page: "# A\n\n```json\n{}\n```\n",
      facts: { file: "present", text: "{}" },
      path: "principles/a.md",
      fault: { kind: "facts-in-both-files", facts: "a.json" },
    },
    {
      name: "a page that starts with no title",
      files: {
        identity: { kind: "principle", name: "a" },
        page: "principles/a.md",
        facts: "principles/a.json",
        factsFile: "present",
      },
      page: "Prose.\n",
      facts: { file: "present", text: "{}" },
      path: "principles/a.md",
      fault: { kind: "title-missing" },
    },
    {
      name: "a page with no facts block and no facts file beside it",
      files: {
        identity: { kind: "principle", name: "a" },
        page: "principles/a.md",
        facts: "principles/a.json",
        factsFile: "absent",
      },
      page: "# A\n",
      facts: { file: "absent" },
      path: "principles/a.md",
      fault: { kind: "facts-file-missing", facts: "a.json" },
    },
  ] as const)("refuses $name, naming the file at fault", ({ files, page, facts, path, fault }) => {
    const prosedItem = createPlacedItem({ files, page, facts });

    expect(prosedItem).toEqual({
      outcome: "failed",
      error: { kind: "malformed", path, detail: { kind: "item", fault } },
    });
  });

  it("refuses facts that are not JSON, naming the JSON file and the parse failure", () => {
    const files: ItemFiles = {
      identity: { kind: "principle", name: "a" },
      page: "principles/a.md",
      facts: "principles/a.json",
      factsFile: "present",
    };

    const prosedItem = createPlacedItem({
      files,
      page: "# A\n",
      facts: { file: "present", text: "nope" },
    });

    expect(prosedItem).toEqual({
      outcome: "failed",
      error: {
        kind: "malformed",
        path: "principles/a.json",
        detail: { kind: "parser-text", parser: "json", text: expect.stringContaining("nope") },
      },
    });
  });

  it("refuses facts that do not fit the item's kind, naming the JSON file", () => {
    const files: ItemFiles = {
      identity: { kind: "rule", name: "a" },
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
        detail: {
          kind: "item",
          fault: {
            kind: "facts-refused",
            fields: [
              { kind: "field-refused", path: ["principle"], refusal: { kind: "missing" } },
              { kind: "field-refused", path: ["standing"], refusal: { kind: "missing" } },
            ],
          },
        },
      },
    });
  });

  it("gives a page that holds its facts block with no facts file beside it to the upgrade, naming the page", () => {
    const files: ItemFiles = {
      identity: { kind: "principle", name: "a" },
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
