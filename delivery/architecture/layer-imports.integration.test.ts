import { assert, describe, expect, it } from "vitest";

import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { findImportsOutside, listBoundaryFiles } from "./import-confinement.ts";
import { LAYER_BOUNDARIES } from "./layer-directions.ts";
import { readRepositoryImports } from "./source-imports.ts";

const KNOWN_FILES = [
  { boundary: "domain", files: expect.arrayContaining(["src/domain/result.ts"]) },
  { boundary: "domain tests", files: expect.arrayContaining(["src/domain/result.test.ts"]) },
  { boundary: "ports", files: expect.arrayContaining(["src/application/ports/host/path-port.ts"]) },
  { boundary: "ports tests", files: expect.any(Array) },
  {
    boundary: "application",
    files: expect.arrayContaining(["src/application/run/version-two-run.ts"]),
  },
  { boundary: "application tests", files: expect.any(Array) },
  {
    boundary: "infrastructure",
    files: expect.arrayContaining(["src/infrastructure/node/path-port.ts"]),
  },
  {
    boundary: "infrastructure tests",
    files: expect.arrayContaining(["src/infrastructure/node/path-port.test.ts"]),
  },
  {
    boundary: "operations",
    files: expect.arrayContaining(["src/operations/check/version-two-check-command.ts"]),
  },
  { boundary: "operations tests", files: expect.any(Array) },
  { boundary: "composition", files: expect.arrayContaining(["src/composition/commands.ts"]) },
  { boundary: "composition tests", files: expect.any(Array) },
  { boundary: "entry", files: expect.arrayContaining(["src/hone.ts"]) },
  { boundary: "entry tests", files: expect.any(Array) },
  { boundary: "unplaced", files: [] },
];

describe("the layer directions of this repository's source and test files under src", () => {
  it("reads a known file from each layer and finds no file outside every layer", async () => {
    const path = createDefaultPathPort({});
    const repoRoot = absolutePathSchema.parse(
      path.join({ segments: [import.meta.dirname, "..", ".."] }),
    );
    const sources = await readRepositoryImports({ repoRoot });
    assert(sources.outcome === "ok", "the repository's source files read");

    const files = listBoundaryFiles({ sources: sources.value, boundaries: LAYER_BOUNDARIES });

    expect(files).toEqual(KNOWN_FILES);
  });

  it("finds no import running against the direction table", async () => {
    const path = createDefaultPathPort({});
    const repoRoot = absolutePathSchema.parse(
      path.join({ segments: [import.meta.dirname, "..", ".."] }),
    );
    const sources = await readRepositoryImports({ repoRoot });
    assert(sources.outcome === "ok", "the repository's source files read");

    const outside = findImportsOutside({
      sources: sources.value,
      boundaries: LAYER_BOUNDARIES,
      path,
    });

    expect(outside).toEqual([]);
  });
});
