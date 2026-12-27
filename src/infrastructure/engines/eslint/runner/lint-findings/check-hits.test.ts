import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { mapRuleHitsToCheckHits } from "./check-hits.ts";

const FILE = "src/a.ts";

describe("mapRuleHitsToCheckHits", () => {
  it("attaches the source line and zero-based column to the named hit", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const hits = mapRuleHitsToCheckHits({
      file: filePath.value,
      ruleHits: [
        {
          check: "authored-class-or-this#class-keyword",
          line: 2,
          column: 3,
          reach: { kind: "point" },
          reported: [],
        },
      ],
      lines: ["", "  class Example {}"],
    });

    expect(hits).toEqual([
      {
        check: "authored-class-or-this#class-keyword",
        file: filePath.value,
        anchor: { line: 2, column: 2 },
        snippet: "class Example {}",
      },
    ]);
  });

  it("trims a line within the snippet limit and cuts a longer one at the hit's column, behind the cut mark", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const hits = mapRuleHitsToCheckHits({
      file: filePath.value,
      ruleHits: [
        {
          check: "authored-class-or-this#class-keyword",
          line: 1,
          column: 5,
          reach: { kind: "point" },
          reported: [],
        },
        {
          check: "authored-class-or-this#class-keyword",
          line: 2,
          column: 203,
          reach: { kind: "point" },
          reported: [],
        },
      ],
      lines: [
        "    class Widget {}  ",
        "  var a=1;var b=2;var c=3;var d=4;var e=5;var a=1;var b=2;var c=3;var d=4;var e=5;var a=1;var b=2;var c=3;var d=4;var e=5;var a=1;var b=2;var c=3;var d=4;var e=5;var a=1;var b=2;var c=3;var d=4;var e=5;class Flagged {}",
      ],
    });

    expect(hits).toEqual([
      {
        check: "authored-class-or-this#class-keyword",
        file: filePath.value,
        anchor: { line: 1, column: 4 },
        snippet: "class Widget {}",
      },
      {
        check: "authored-class-or-this#class-keyword",
        file: filePath.value,
        anchor: { line: 2, column: 202 },
        snippet: "…class Flagged {}",
      },
    ]);
  });

  it.each([
    {
      span: "of a typed declaration on one line",
      lines: ["let item_count: number = 0;"],
      endLine: 1,
      endColumn: 23,
      name: "item_count",
      snippet: "let item_count: number = 0;",
    },
    {
      span: "whose type runs onto the next line",
      lines: ["let item_count:", "  number = 0;"],
      endLine: 2,
      endColumn: 9,
      name: "item_count",
      snippet: "let item_count:",
    },
  ] as const)(
    "names the declared name at the start of a span $span as the flagged name",
    ({ lines, endLine, endColumn, name, snippet }) => {
      const filePath = createRepoPath(FILE);
      assert(filePath.outcome === "ok");

      const hits = mapRuleHitsToCheckHits({
        file: filePath.value,
        ruleHits: [
          {
            check: "name-off-its-casing#naming-convention",
            line: 1,
            column: 5,
            reach: { kind: "spanned", endLine, endColumn },
            reported: ["flagged-name"],
          },
        ],
        lines,
      });

      expect(hits).toStrictEqual([
        {
          check: "name-off-its-casing#naming-convention",
          file: filePath.value,
          anchor: { line: 1, column: 4 },
          snippet,
          specifics: { "flagged-name": name },
        },
      ]);
    },
  );

  it.each([
    { hit: "a point hit", reach: { kind: "point" }, reported: ["flagged-name"] },
    {
      hit: "a spanned hit of a check that reports nothing",
      reach: { kind: "spanned", endLine: 1, endColumn: 15 },
      reported: [],
    },
  ] as const)("adds no specifics to $hit", ({ reach, reported }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const hits = mapRuleHitsToCheckHits({
      file: filePath.value,
      ruleHits: [
        { check: "name-off-its-casing#naming-convention", line: 1, column: 5, reach, reported },
      ],
      lines: ["let item_count = 0;"],
    });

    expect(hits).toStrictEqual([
      {
        check: "name-off-its-casing#naming-convention",
        file: filePath.value,
        anchor: { line: 1, column: 4 },
        snippet: "let item_count = 0;",
      },
    ]);
  });
});
