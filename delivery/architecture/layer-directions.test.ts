import { describe, expect, it } from "vitest";

import { createPathPort } from "../../src/infrastructure/node/path-port.ts";
import { findImportsOutside, listBoundaryFiles } from "./import-confinement.ts";
import { LAYER_BOUNDARIES } from "./layer-directions.ts";
import type { ImportForm } from "./module-imports.ts";

describe("LAYER_BOUNDARIES", () => {
  it.each<{ boundary: string; file: string; specifier: string; form: ImportForm }>([
    {
      boundary: "domain",
      file: "src/domain/a.ts",
      specifier: "../application/ports/b.ts",
      form: "value",
    },
    {
      boundary: "domain",
      file: "src/domain/a.ts",
      specifier: "../application/b.ts",
      form: "value",
    },
    {
      boundary: "domain",
      file: "src/domain/a.ts",
      specifier: "../infrastructure/b.ts",
      form: "value",
    },
    { boundary: "domain", file: "src/domain/a.ts", specifier: "../operations/b.ts", form: "value" },
    {
      boundary: "domain",
      file: "src/domain/a.ts",
      specifier: "../composition/b.ts",
      form: "value",
    },
    { boundary: "domain", file: "src/domain/a.ts", specifier: "../b.ts", form: "value" },
    { boundary: "domain", file: "src/domain/a.ts", specifier: "zod", form: "value" },
    { boundary: "ports", file: "src/application/ports/a.ts", specifier: "../b.ts", form: "value" },
    {
      boundary: "ports",
      file: "src/application/ports/a.ts",
      specifier: "../../infrastructure/b.ts",
      form: "value",
    },
    {
      boundary: "ports",
      file: "src/application/ports/a.ts",
      specifier: "../../operations/b.ts",
      form: "value",
    },
    {
      boundary: "ports",
      file: "src/application/ports/a.ts",
      specifier: "../../composition/b.ts",
      form: "value",
    },
    {
      boundary: "ports",
      file: "src/application/ports/a.ts",
      specifier: "../../b.ts",
      form: "value",
    },
    { boundary: "ports", file: "src/application/ports/a.ts", specifier: "zod", form: "value" },
    {
      boundary: "application",
      file: "src/application/a.ts",
      specifier: "../infrastructure/b.ts",
      form: "value",
    },
    {
      boundary: "application",
      file: "src/application/a.ts",
      specifier: "../operations/b.ts",
      form: "value",
    },
    {
      boundary: "application",
      file: "src/application/a.ts",
      specifier: "../composition/b.ts",
      form: "value",
    },
    { boundary: "application", file: "src/application/a.ts", specifier: "../b.ts", form: "value" },
    { boundary: "application", file: "src/application/a.ts", specifier: "zod", form: "value" },
    {
      boundary: "infrastructure",
      file: "src/infrastructure/a.ts",
      specifier: "../application/b.ts",
      form: "value",
    },
    {
      boundary: "infrastructure",
      file: "src/infrastructure/a.ts",
      specifier: "../operations/b.ts",
      form: "value",
    },
    {
      boundary: "infrastructure",
      file: "src/infrastructure/a.ts",
      specifier: "../composition/b.ts",
      form: "value",
    },
    {
      boundary: "infrastructure",
      file: "src/infrastructure/a.ts",
      specifier: "../b.ts",
      form: "value",
    },
    {
      boundary: "operations",
      file: "src/operations/a.ts",
      specifier: "../infrastructure/b.ts",
      form: "value",
    },
    {
      boundary: "operations",
      file: "src/operations/a.ts",
      specifier: "../composition/b.ts",
      form: "value",
    },
    { boundary: "operations", file: "src/operations/a.ts", specifier: "../b.ts", form: "value" },
    { boundary: "operations", file: "src/operations/a.ts", specifier: "zod", form: "value" },
    { boundary: "composition", file: "src/composition/a.ts", specifier: "../b.ts", form: "value" },
    {
      boundary: "domain",
      file: "src/domain/model.ts",
      specifier: "../infrastructure/engine.ts",
      form: "type-only",
    },
    { boundary: "domain", file: "src/domain/model.ts", specifier: "zod", form: "value" },
    {
      boundary: "ports",
      file: "src/application/ports/port.ts",
      specifier: "../use.ts",
      form: "type-only",
    },
    {
      boundary: "application",
      file: "src/application/use.ts",
      specifier: "../composition/compose.ts",
      form: "value",
    },
    {
      boundary: "operations",
      file: "src/operations/operation.ts",
      specifier: "../infrastructure/engine.ts",
      form: "dynamic",
    },
    {
      boundary: "composition",
      file: "src/composition/compose.ts",
      specifier: "../hone.ts",
      form: "value",
    },
    {
      boundary: "domain tests",
      file: "src/domain/model.test.ts",
      specifier: "../infrastructure/engine.ts",
      form: "value",
    },
    { boundary: "domain", file: "src/domain/untested.ts", specifier: "vitest", form: "value" },
    {
      boundary: "infrastructure",
      file: "src/infrastructure/engine.ts",
      specifier: "vitest",
      form: "value",
    },
    {
      boundary: "domain",
      file: "src/domain/model.ts",
      specifier: "../../rules/rule.ts",
      form: "value",
    },
    {
      boundary: "unplaced",
      file: "src/elsewhere/stray.ts",
      specifier: "../domain/model.ts",
      form: "type-only",
    },
  ])(
    "refuses, for $boundary, a $form import of $specifier in $file",
    ({ boundary, file, specifier, form }) => {
      const outside = findImportsOutside({
        sources: [{ file, imports: [{ specifier, kind: "import", form, names: [] }] }],
        boundaries: LAYER_BOUNDARIES,
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      });

      expect(outside).toEqual([{ boundary, file, specifier, kind: "import", form, names: [] }]);
    },
  );

  it.each<{ file: string; specifier: string; form: ImportForm }>([
    { file: "src/domain/a.ts", specifier: "./b.ts", form: "value" },
    { file: "src/application/ports/a.ts", specifier: "../../domain/b.ts", form: "value" },
    { file: "src/application/ports/a.ts", specifier: "./b.ts", form: "value" },
    { file: "src/application/a.ts", specifier: "../domain/b.ts", form: "value" },
    { file: "src/application/a.ts", specifier: "./ports/b.ts", form: "value" },
    { file: "src/application/a.ts", specifier: "./b.ts", form: "value" },
    { file: "src/infrastructure/a.ts", specifier: "../domain/b.ts", form: "value" },
    { file: "src/infrastructure/a.ts", specifier: "../application/ports/b.ts", form: "value" },
    { file: "src/infrastructure/a.ts", specifier: "./b.ts", form: "value" },
    { file: "src/infrastructure/a.ts", specifier: "zod", form: "value" },
    { file: "src/operations/a.ts", specifier: "../domain/b.ts", form: "value" },
    { file: "src/operations/a.ts", specifier: "../application/ports/b.ts", form: "value" },
    { file: "src/operations/a.ts", specifier: "../application/b.ts", form: "value" },
    { file: "src/operations/a.ts", specifier: "./b.ts", form: "value" },
    { file: "src/composition/a.ts", specifier: "../domain/b.ts", form: "value" },
    { file: "src/composition/a.ts", specifier: "../application/ports/b.ts", form: "value" },
    { file: "src/composition/a.ts", specifier: "../application/b.ts", form: "value" },
    { file: "src/composition/a.ts", specifier: "../infrastructure/b.ts", form: "value" },
    { file: "src/composition/a.ts", specifier: "../operations/b.ts", form: "value" },
    { file: "src/composition/a.ts", specifier: "./b.ts", form: "value" },
    { file: "src/composition/a.ts", specifier: "zod", form: "value" },
    { file: "src/a.ts", specifier: "./domain/b.ts", form: "value" },
    { file: "src/a.ts", specifier: "./application/ports/b.ts", form: "value" },
    { file: "src/a.ts", specifier: "./application/b.ts", form: "value" },
    { file: "src/a.ts", specifier: "./infrastructure/b.ts", form: "value" },
    { file: "src/a.ts", specifier: "./operations/b.ts", form: "value" },
    { file: "src/a.ts", specifier: "./composition/b.ts", form: "value" },
    { file: "src/a.ts", specifier: "./b.ts", form: "value" },
    { file: "src/a.ts", specifier: "zod", form: "value" },
    { file: "src/domain/model.ts", specifier: "./other.ts", form: "value" },
    {
      file: "src/application/ports/port.ts",
      specifier: "../../domain/model.ts",
      form: "type-only",
    },
    { file: "src/application/use.ts", specifier: "./ports/port.ts", form: "type-only" },
    { file: "src/operations/operation.ts", specifier: "../application/use.ts", form: "value" },
    { file: "src/infrastructure/engine.ts", specifier: "node:fs/promises", form: "value" },
    {
      file: "src/infrastructure/engine.ts",
      specifier: "../application/ports/port.ts",
      form: "type-only",
    },
    { file: "src/composition/compose.ts", specifier: "zod", form: "value" },
    { file: "src/composition/compose.ts", specifier: "../operations/operation.ts", form: "value" },
    { file: "src/hone.ts", specifier: "./composition/compose.ts", form: "value" },
    { file: "src/domain/model.test.ts", specifier: "vitest", form: "value" },
    { file: "src/domain/model.test.ts", specifier: "./model.ts", form: "value" },
  ])("allows a $form import of $specifier in $file", ({ file, specifier, form }) => {
    const outside = findImportsOutside({
      sources: [{ file, imports: [{ specifier, kind: "import", form, names: [] }] }],
      boundaries: LAYER_BOUNDARIES,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
    });

    expect(outside).toEqual([]);
  });

  it("places a source file outside every layer as unplaced", () => {
    const sources = [
      { file: "src/domain/model.ts", imports: [] },
      { file: "src/elsewhere/stray.ts", imports: [] },
      { file: "delivery/release/changelog.ts", imports: [] },
    ];

    const files = listBoundaryFiles({ sources, boundaries: LAYER_BOUNDARIES });

    expect(files).toContainEqual({ boundary: "unplaced", files: ["src/elsewhere/stray.ts"] });
  });
});
