import { describe, expect, it } from "vitest";

import type { WrittenImport } from "../../src/domain/runner/written-import-types.ts";
import { mapWrittenImportToModuleImport } from "./module-imports.ts";

describe("mapWrittenImportToModuleImport", () => {
  it.each<{ readonly written: WrittenImport; readonly expected: string }>([
    {
      written: {
        form: "import-from",
        binding: "value",
        position: 0,
        specifier: { site: "literal", text: "zod", start: 1, end: 4, line: 1 },
      },
      expected: "value",
    },
    {
      written: {
        form: "import-from",
        binding: "type-only",
        position: 0,
        specifier: { site: "literal", text: "zod", start: 1, end: 4, line: 1 },
      },
      expected: "type-only",
    },
    {
      written: {
        form: "import-from",
        binding: "named-types",
        position: 0,
        specifier: { site: "literal", text: "zod", start: 1, end: 4, line: 1 },
      },
      expected: "value",
    },
    {
      written: {
        form: "export-from",
        binding: "type-only",
        position: 0,
        specifier: { site: "literal", text: "zod", start: 1, end: 4, line: 1 },
      },
      expected: "type-only",
    },
    {
      written: {
        form: "export-from",
        binding: "named-types",
        position: 0,
        specifier: { site: "literal", text: "zod", start: 1, end: 4, line: 1 },
      },
      expected: "value",
    },
    {
      written: {
        form: "import-equals",
        binding: "type-only",
        position: 0,
        specifier: { site: "literal", text: "zod", start: 1, end: 4, line: 1 },
      },
      expected: "type-only",
    },
    {
      written: {
        form: "import-equals",
        binding: "value",
        position: 0,
        specifier: { site: "literal", text: "zod", start: 1, end: 4, line: 1 },
      },
      expected: "value",
    },
    {
      written: {
        form: "import-type",
        position: 0,
        specifier: { site: "literal", text: "zod", start: 1, end: 4, line: 1 },
      },
      expected: "type-only",
    },
    {
      written: {
        form: "side-effect-import",
        position: 0,
        specifier: { site: "literal", text: "zod", start: 1, end: 4, line: 1 },
      },
      expected: "value",
    },
    {
      written: {
        form: "import-call",
        position: 0,
        specifier: { site: "literal", text: "zod", start: 1, end: 4, line: 1 },
      },
      expected: "dynamic",
    },
    {
      written: {
        form: "require-call",
        position: 0,
        specifier: { site: "literal", text: "zod", start: 1, end: 4, line: 1 },
      },
      expected: "dynamic",
    },
    {
      written: {
        form: "module-mock",
        position: 0,
        specifier: { site: "literal", text: "zod", start: 1, end: 4, line: 1 },
      },
      expected: "dynamic",
    },
  ])(
    "gives a $written.form with binding $written.binding the form $expected",
    ({ written, expected }) => {
      const moduleImport = mapWrittenImportToModuleImport(written);

      expect(moduleImport).toEqual({ specifier: "zod", form: expected });
    },
  );

  it("gives a computed specifier its source text", () => {
    const written: WrittenImport = {
      form: "import-call",
      position: 0,
      specifier: { site: "computed", text: "`./${name}.ts`", line: 3 },
    };

    const moduleImport = mapWrittenImportToModuleImport(written);

    expect(moduleImport).toEqual({ specifier: "`./${name}.ts`", form: "dynamic" });
  });
});
