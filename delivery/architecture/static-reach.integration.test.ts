import { assert, describe, expect, it } from "vitest";

import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { readRepositoryImports } from "./source-imports.ts";
import { mapEntryToStaticReach } from "./static-reach.ts";

describe("what Hone's ESLint plugin entry loads as it is imported", () => {
  it("leaves out the TypeScript ESLint parser, which fails as it loads under a TypeScript 7 root, while the ESLint runner loads it", async () => {
    const path = createDefaultPathPort({});
    const repoRoot = absolutePathSchema.parse(
      path.join({ segments: [import.meta.dirname, "..", ".."] }),
    );
    const sources = await readRepositoryImports({ repoRoot });
    assert(sources.outcome === "ok", "the repository's source files read");

    const plugin = mapEntryToStaticReach({
      sources: sources.value,
      entry: "src/eslint-plugin.ts",
      path,
    });
    const runner = mapEntryToStaticReach({
      sources: sources.value,
      entry: "src/infrastructure/engines/eslint/runner/runner.ts",
      path,
    });

    expect({ plugin: plugin.outside, runner: runner.outside }).toEqual({
      plugin: expect.not.arrayContaining(["@typescript-eslint/parser"]),
      runner: expect.arrayContaining(["@typescript-eslint/parser", "eslint"]),
    });
  });
});
