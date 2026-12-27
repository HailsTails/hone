import { assert, describe, expect, it } from "vitest";

import { createPathPort } from "../../node/path-port.ts";
import { mapImportsToPieceFindings, mapImportsToPieceRefusals } from "./piece-import-rules.ts";
import { mapFileToNamedPieceLocations, type PieceLocation } from "./piece-location.ts";

const INSTALL_ROOT = "packages/hone";

const WALKER_PIECE: PieceLocation = {
  file: "packages/hone/src/infrastructure/engines/walker/authored-class-or-this/class-keyword/class-syntax.ts",
  ruleSetRoot: INSTALL_ROOT,
  engine: "walker",
  ownFolders: [
    [
      INSTALL_ROOT,
      "src",
      "infrastructure",
      "engines",
      "walker",
      "authored-class-or-this",
      "class-keyword",
    ],
  ],
};

const path = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

describe("mapImportsToPieceRefusals", () => {
  it.each([
    {
      name: "a relative import inside the piece's own folder",
      form: { form: "import-from", binding: "value" },
      text: "./nested/helper.ts",
    },
    {
      name: "a relative import of the piece's own engine runner",
      form: { form: "import-from", binding: "type-only" },
      text: "../../runner/walker-piece.ts",
    },
    {
      name: "a relative import of the domain",
      form: { form: "import-from", binding: "type-only" },
      text: "../../../../../../src/domain/values/result.ts",
    },
    {
      name: "a relative import of the infrastructure's shared kernel",
      form: { form: "import-from", binding: "value" },
      text: "../../../../kernel/jsonc-parse.ts",
    },
    {
      name: "a type import of a package its runner lists",
      form: { form: "import-from", binding: "type-only" },
      text: "typescript",
    },
    {
      name: "a type re-export of a package its runner lists",
      form: { form: "export-from", binding: "type-only" },
      text: "typescript",
    },
    { name: "a module mock", form: { form: "module-mock" }, text: "typescript" },
  ] as const)("allows $name", ({ form, text }) => {
    const refusals = mapImportsToPieceRefusals({
      path,
      installRoot: INSTALL_ROOT,
      piece: WALKER_PIECE,
      imports: [
        { ...form, position: 0, specifier: { site: "literal", text, start: 1, end: 2, line: 1 } },
      ],
      typePackages: ["typescript"],
    });

    expect(refusals).toEqual([]);
  });

  it.each([
    {
      name: "a relative import of another engine's piece for the same check",
      form: { form: "import-from", binding: "value" },
      text: "../../../eslint/authored-class-or-this/class-keyword/class-keyword.ts",
      reason: "outside-piece-reach",
    },
    {
      name: "a type import of another symptom's piece in the same engine",
      form: { form: "import-from", binding: "type-only" },
      text: "../../loop-keyword/loops/no-for-of.ts",
      reason: "outside-piece-reach",
    },
    {
      name: "a type import of the records folder only the upgrade reads",
      form: { form: "import-from", binding: "type-only" },
      text: "../../../../upgrade/discipline-exceptions-folder/clause-address.ts",
      reason: "outside-piece-reach",
    },
    {
      name: "a re-export of another engine's runner",
      form: { form: "export-from", binding: "value" },
      text: "../../../eslint/runner/eslint-instance.ts",
      reason: "outside-piece-reach",
    },
    {
      name: "a side-effect import outside its reach",
      form: { form: "side-effect-import" },
      text: "../../loop-keyword/loops/register.ts",
      reason: "outside-piece-reach",
    },
    {
      name: "a value import of a package its runner lists",
      form: { form: "import-from", binding: "value" },
      text: "typescript",
      reason: "value-import-of-package",
    },
    {
      name: "a named import of only types from a package its runner lists",
      form: { form: "import-from", binding: "named-types" },
      text: "typescript",
      reason: "value-import-of-package",
    },
    {
      name: "a re-export of only named types from a package its runner lists",
      form: { form: "export-from", binding: "named-types" },
      text: "typescript",
      reason: "value-import-of-package",
    },
    {
      name: "a named import of only types from a package its runner does not list",
      form: { form: "import-from", binding: "named-types" },
      text: "acorn",
      reason: "value-import-of-package",
    },
    {
      name: "a side-effect import of a package its runner lists",
      form: { form: "side-effect-import" },
      text: "typescript",
      reason: "value-import-of-package",
    },
    {
      name: "a type import of a package its runner does not list",
      form: { form: "import-from", binding: "type-only" },
      text: "acorn",
      reason: "package-not-listed",
    },
    {
      name: "a dynamic import inside the piece's own folder",
      form: { form: "import-call" },
      text: "./nested/helper.ts",
      reason: "dynamic-import",
    },
    {
      name: "a require call inside the piece's own folder",
      form: { form: "require-call" },
      text: "./nested/helper.ts",
      reason: "dynamic-import",
    },
    {
      name: "an import type of a package its runner lists",
      form: { form: "import-type" },
      text: "typescript",
      reason: "dynamic-import",
    },
    {
      name: "a type-only import-equals of a package its runner lists",
      form: { form: "import-equals", binding: "type-only" },
      text: "typescript",
      reason: "dynamic-import",
    },
  ] as const)("refuses $name as $reason", ({ form, text, reason }) => {
    const refusals = mapImportsToPieceRefusals({
      path,
      installRoot: INSTALL_ROOT,
      piece: WALKER_PIECE,
      imports: [
        { ...form, position: 0, specifier: { site: "literal", text, start: 1, end: 2, line: 1 } },
      ],
      typePackages: ["typescript"],
    });

    expect(refusals).toEqual([{ specifier: text, reason }]);
  });

  it("allows a module mock whose module is computed", () => {
    const refusals = mapImportsToPieceRefusals({
      path,
      installRoot: INSTALL_ROOT,
      piece: WALKER_PIECE,
      imports: [
        {
          form: "module-mock",
          position: 0,
          specifier: { site: "computed", text: "name", line: 7 },
        },
      ],
      typePackages: ["typescript"],
    });

    expect(refusals).toEqual([]);
  });

  it("refuses a load whose module is computed, at its line", () => {
    const refusals = mapImportsToPieceRefusals({
      path,
      installRoot: INSTALL_ROOT,
      piece: WALKER_PIECE,
      imports: [
        {
          form: "import-call",
          position: 0,
          specifier: { site: "computed", text: "name", line: 7 },
        },
      ],
      typePackages: ["typescript"],
    });

    expect(refusals).toEqual([{ line: 7, reason: "computed-import" }]);
  });

  it("allows a piece to import from each of its own folders", () => {
    const refusals = mapImportsToPieceRefusals({
      path,
      installRoot: INSTALL_ROOT,
      piece: {
        file: "tools/acme/pieces/scratch-files.ts",
        ruleSetRoot: "tools/acme",
        engine: "walker",
        ownFolders: [
          ["tools/acme", "pieces"],
          ["tools/acme", "shared-rules"],
        ],
      },
      imports: [
        {
          form: "import-from",
          binding: "value",
          position: 0,
          specifier: {
            site: "literal",
            text: "../shared-rules/names.ts",
            start: 1,
            end: 2,
            line: 1,
          },
        },
      ],
      typePackages: [],
    });

    expect(refusals).toEqual([]);
  });

  it("refuses a named piece's import of its symptom's page, which is no part of its reach", () => {
    const refusals = mapImportsToPieceRefusals({
      path,
      installRoot: INSTALL_ROOT,
      piece: {
        file: "tools/acme/engines/walker/scratch-file/scratch-files/scratch-files.ts",
        ruleSetRoot: "tools/acme",
        engine: "walker",
        ownFolders: [["tools/acme", "engines", "walker", "scratch-file", "scratch-files"]],
      },
      imports: [
        {
          form: "import-from",
          binding: "value",
          position: 0,
          specifier: {
            site: "literal",
            text: "../../../../rules/markdown/symptoms/scratch-file.md",
            start: 1,
            end: 2,
            line: 1,
          },
        },
      ],
      typePackages: ["typescript"],
    });

    expect(refusals).toEqual([
      {
        specifier: "../../../../rules/markdown/symptoms/scratch-file.md",
        reason: "outside-piece-reach",
      },
    ]);
  });
});

describe("mapImportsToPieceFindings", () => {
  it("lists every piece among the files and each refused import with its file", () => {
    const findings = mapImportsToPieceFindings({
      path,
      installRoot: "../..",
      ruleSets: [
        { root: "../..", mapFileToLocations: mapFileToNamedPieceLocations },
        { root: "../../tools/acme", mapFileToLocations: mapFileToNamedPieceLocations },
      ],
      files: [
        {
          file: "../../src/infrastructure/engines/walker/authored-class-or-this/class-keyword/class-syntax.ts",
          imports: [
            {
              form: "import-from",
              binding: "type-only",
              position: 0,
              specifier: { site: "literal", text: "acorn", start: 1, end: 2, line: 1 },
            },
          ],
        },
        {
          file: "../../tools/acme/engines/walker/scratch-file/scratch-files/scratch-files.ts",
          imports: [],
        },
      ],
      typePackageTexts: {
        "../../src/infrastructure/engines/oxlint/runner/piece-type-packages.json": "invalid JSON",
        "../../src/infrastructure/engines/walker/runner/piece-type-packages.json": '["typescript"]',
      },
    });

    expect(findings).toEqual({
      outcome: "ok",
      value: {
        pieces: [
          {
            file: "../../src/infrastructure/engines/walker/authored-class-or-this/class-keyword/class-syntax.ts",
            ruleSetRoot: "../..",
            engine: "walker",
            ownFolders: [
              [
                "../..",
                "src",
                "infrastructure",
                "engines",
                "walker",
                "authored-class-or-this",
                "class-keyword",
              ],
            ],
          },
          {
            file: "../../tools/acme/engines/walker/scratch-file/scratch-files/scratch-files.ts",
            ruleSetRoot: "../../tools/acme",
            engine: "walker",
            ownFolders: [
              ["../../tools/acme", "engines", "walker", "scratch-file", "scratch-files"],
            ],
          },
        ],
        refusals: [
          {
            file: "../../src/infrastructure/engines/walker/authored-class-or-this/class-keyword/class-syntax.ts",
            specifier: "acorn",
            reason: "package-not-listed",
          },
        ],
      },
    });
  });

  it("lists every refused import of every file, in order", () => {
    const findings = mapImportsToPieceFindings({
      path,
      installRoot: "../..",
      ruleSets: [{ root: "../..", mapFileToLocations: mapFileToNamedPieceLocations }],
      files: [
        {
          file: "../../src/infrastructure/engines/walker/authored-class-or-this/class-keyword/class-syntax.ts",
          imports: [
            {
              form: "import-call",
              position: 0,
              specifier: { site: "computed", text: "name", line: 1 },
            },
            {
              form: "require-call",
              position: 9,
              specifier: { site: "computed", text: "name", line: 2 },
            },
          ],
        },
        {
          file: "../../src/infrastructure/engines/walker/authored-class-or-this/class-keyword/helper.ts",
          imports: [
            {
              form: "import-call",
              position: 0,
              specifier: { site: "computed", text: "name", line: 3 },
            },
          ],
        },
      ],
      typePackageTexts: {
        "../../src/infrastructure/engines/walker/runner/piece-type-packages.json": '["typescript"]',
      },
    });

    assert(findings.outcome === "ok");
    expect(findings.value.refusals).toEqual([
      {
        file: "../../src/infrastructure/engines/walker/authored-class-or-this/class-keyword/class-syntax.ts",
        line: 1,
        reason: "computed-import",
      },
      {
        file: "../../src/infrastructure/engines/walker/authored-class-or-this/class-keyword/class-syntax.ts",
        line: 2,
        reason: "computed-import",
      },
      {
        file: "../../src/infrastructure/engines/walker/authored-class-or-this/class-keyword/helper.ts",
        line: 3,
        reason: "computed-import",
      },
    ]);
  });

  it("fails when a piece's runner has no piece type packages file", () => {
    const findings = mapImportsToPieceFindings({
      path,
      installRoot: "../..",
      ruleSets: [{ root: "../..", mapFileToLocations: mapFileToNamedPieceLocations }],
      files: [
        {
          file: "../../src/infrastructure/engines/walker/authored-class-or-this/class-keyword/helper.ts",
          imports: [],
        },
      ],
      typePackageTexts: {},
    });

    expect(findings).toEqual({
      outcome: "failed",
      error: {
        kind: "type-packages-missing",
        path: "../../src/infrastructure/engines/walker/runner/piece-type-packages.json",
      },
    });
  });

  it("fails with a file its rule set refuses to place", () => {
    const file = "../../tools/acme/engines/biome/scratch-file/scratch-files/scratch-files.ts";

    const findings = mapImportsToPieceFindings({
      path,
      installRoot: "../..",
      ruleSets: [{ root: "../../tools/acme", mapFileToLocations: mapFileToNamedPieceLocations }],
      files: [{ file, imports: [] }],
      typePackageTexts: {},
    });

    expect(findings).toEqual({
      outcome: "failed",
      error: { kind: "unknown-engine", file, engine: "biome" },
    });
  });
});
