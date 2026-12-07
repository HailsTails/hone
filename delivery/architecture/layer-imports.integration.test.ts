import { assert, describe, expect, it } from "vitest";

import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { findImportsOutside, listBoundaryFiles } from "./import-confinement.ts";
import { LAYER_BOUNDARIES } from "./layer-directions.ts";
import { readRepositoryImports } from "./source-imports.ts";

describe("the layer directions of this repository's source and test files under src", () => {
  it("reads a known file from each layer and finds no file outside every layer", async () => {
    const path = createDefaultPathPort({});
    const repoRoot = absolutePathSchema.parse(
      path.join({ segments: [import.meta.dirname, "..", ".."] }),
    );
    const sources = await readRepositoryImports({ repoRoot });
    assert(sources.outcome === "ok", "the repository's source files read");

    const files = listBoundaryFiles({ sources: sources.value, boundaries: LAYER_BOUNDARIES });

    expect(files).toEqual([
      { boundary: "domain", files: expect.arrayContaining(["src/domain/result.ts"]) },
      { boundary: "domain tests", files: expect.arrayContaining(["src/domain/result.test.ts"]) },
      {
        boundary: "ports",
        files: expect.arrayContaining(["src/application/ports/host/path-port.ts"]),
      },
      {
        boundary: "ports tests",
        files: expect.arrayContaining(["src/application/ports/host/module-extension.test.ts"]),
      },
      {
        boundary: "application",
        files: expect.arrayContaining(["src/application/run/version-two-run.ts"]),
      },
      {
        boundary: "application tests",
        files: expect.arrayContaining(["src/application/records/read-hone-records.test.ts"]),
      },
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
      {
        boundary: "operations tests",
        files: expect.arrayContaining(["src/operations/version-two-record-commands.test.ts"]),
      },
      { boundary: "composition", files: expect.arrayContaining(["src/composition/commands.ts"]) },
      {
        boundary: "composition tests",
        files: expect.arrayContaining(["src/composition/base-request.test.ts"]),
      },
      { boundary: "entry", files: expect.arrayContaining(["src/hone.ts"]) },
      { boundary: "entry tests", files: expect.arrayContaining(["src/tool-command.test.ts"]) },
      { boundary: "unplaced", files: [] },
    ]);
  });

  it("finds no import outside a layer's package and test-framework lines", async () => {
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
