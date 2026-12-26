import { describe, expect, it } from "vitest";

import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { createRepeatedPatternHits } from "./other-writers.ts";

describe("other files that write a pattern", () => {
  it.each([
    {
      others: 1,
      findings: 2,
      filesPatterns: [
        {
          file: repoPathSchema.parse("src/rows-9.ts"),
          patterns: [
            {
              key: "/\\s+/g",
              written: "/\\s+/g",
              hit: { anchor: { line: 1, column: 14 }, snippet: "/\\s+/g" },
            },
          ],
        },
        {
          file: repoPathSchema.parse("src/rows-1.ts"),
          patterns: [
            {
              key: "/\\s+/g",
              written: "/\\s+/g",
              hit: { anchor: { line: 1, column: 14 }, snippet: "/\\s+/g" },
            },
          ],
        },
      ],
      shown: ["src/rows-1.ts"],
      more: 0,
    },
    {
      others: 3,
      findings: 4,
      filesPatterns: [
        {
          file: repoPathSchema.parse("src/rows-9.ts"),
          patterns: [
            {
              key: "/\\s+/g",
              written: "/\\s+/g",
              hit: { anchor: { line: 1, column: 14 }, snippet: "/\\s+/g" },
            },
          ],
        },
        {
          file: repoPathSchema.parse("src/rows-3.ts"),
          patterns: [
            {
              key: "/\\s+/g",
              written: "/\\s+/g",
              hit: { anchor: { line: 1, column: 14 }, snippet: "/\\s+/g" },
            },
          ],
        },
        {
          file: repoPathSchema.parse("src/rows-2.ts"),
          patterns: [
            {
              key: "/\\s+/g",
              written: "/\\s+/g",
              hit: { anchor: { line: 1, column: 14 }, snippet: "/\\s+/g" },
            },
          ],
        },
        {
          file: repoPathSchema.parse("src/rows-1.ts"),
          patterns: [
            {
              key: "/\\s+/g",
              written: "/\\s+/g",
              hit: { anchor: { line: 1, column: 14 }, snippet: "/\\s+/g" },
            },
          ],
        },
      ],
      shown: ["src/rows-1.ts", "src/rows-2.ts", "src/rows-3.ts"],
      more: 0,
    },
    {
      others: 4,
      findings: 5,
      filesPatterns: [
        {
          file: repoPathSchema.parse("src/rows-9.ts"),
          patterns: [
            {
              key: "/\\s+/g",
              written: "/\\s+/g",
              hit: { anchor: { line: 1, column: 14 }, snippet: "/\\s+/g" },
            },
          ],
        },
        {
          file: repoPathSchema.parse("src/rows-4.ts"),
          patterns: [
            {
              key: "/\\s+/g",
              written: "/\\s+/g",
              hit: { anchor: { line: 1, column: 14 }, snippet: "/\\s+/g" },
            },
          ],
        },
        {
          file: repoPathSchema.parse("src/rows-3.ts"),
          patterns: [
            {
              key: "/\\s+/g",
              written: "/\\s+/g",
              hit: { anchor: { line: 1, column: 14 }, snippet: "/\\s+/g" },
            },
          ],
        },
        {
          file: repoPathSchema.parse("src/rows-2.ts"),
          patterns: [
            {
              key: "/\\s+/g",
              written: "/\\s+/g",
              hit: { anchor: { line: 1, column: 14 }, snippet: "/\\s+/g" },
            },
          ],
        },
        {
          file: repoPathSchema.parse("src/rows-1.ts"),
          patterns: [
            {
              key: "/\\s+/g",
              written: "/\\s+/g",
              hit: { anchor: { line: 1, column: 14 }, snippet: "/\\s+/g" },
            },
          ],
        },
      ],
      shown: ["src/rows-1.ts", "src/rows-2.ts", "src/rows-3.ts"],
      more: 1,
    },
  ])(
    "names the first three other files in code-unit order and counts the rest, for $others other files",
    ({ filesPatterns, findings, shown, more }) => {
      const addresses = ["duplicate-decision#regular-expression-restated"] as const;

      const hits = createRepeatedPatternHits({ addresses, filesPatterns });

      expect(hits).toHaveLength(findings);
      expect(hits).toContainEqual({
        check: "duplicate-decision#regular-expression-restated",
        file: "src/rows-9.ts",
        anchor: { line: 1, column: 14 },
        snippet: "/\\s+/g",
        specifics: { pattern: "/\\s+/g" },
        alsoWrittenIn: { files: shown, more },
      });
    },
  );
});
