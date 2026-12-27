import { assert, describe, expect, it } from "vitest";

import { createCatalogueName } from "../../../domain/language-layer/catalogue-name.ts";
import { createDisciplineId } from "../../../domain/rule-set/upgrade/create-discipline-id.ts";
import { createPathPort } from "../../node/path-port.ts";
import {
  mapImportsToPieceFindings,
  mapImportsToPieceRefusals,
  type PieceLocation,
  pieceFilesOf,
} from "./piece-import-rules.ts";

const INSTALL_ROOT = "packages/hone";
const TEAM_ROOT = "tools/acme";
const TEAM_PIECE_FOLDER = "tools/acme/engines/walker/scratch-file/scratch-files";

const path = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

describe("pieceFilesOf", () => {
  it("lists a non-test TypeScript file in an install piece folder with its rule set, mechanism and discipline", () => {
    const classDiscipline = createDisciplineId("CD-14");
    assert(classDiscipline.outcome === "ok");
    const walkerPiece: PieceLocation = {
      file: "packages/hone/src/infrastructure/engines/walker/CD-14/class-syntax.ts",
      ruleSetRoot: INSTALL_ROOT,
      mechanism: "walker",
      discipline: classDiscipline.value,
    };

    const files = pieceFilesOf({
      trackedPaths: [
        "packages/hone/src/infrastructure/engines/walker/CD-14/class-syntax.ts",
        "packages/hone/src/infrastructure/engines/walker/CD-14/class-syntax.test.ts",
        "packages/hone/src/infrastructure/engines/walker/CD-14/piece.json",
      ],
      ruleSetRoots: [INSTALL_ROOT, "packages/hone/tests/probe-rule-set"],
      installRoot: INSTALL_ROOT,
    });

    expect(files).toEqual({ outcome: "ok", value: [walkerPiece] });
  });

  it("lists a team's piece file under its engines folder with its engine, symptom and check", () => {
    const files = pieceFilesOf({
      trackedPaths: [`${TEAM_PIECE_FOLDER}/scratch-files.ts`],
      ruleSetRoots: [INSTALL_ROOT, TEAM_ROOT],
      installRoot: INSTALL_ROOT,
    });

    expect(files).toEqual({
      outcome: "ok",
      value: [
        {
          file: "tools/acme/engines/walker/scratch-file/scratch-files/scratch-files.ts",
          ruleSetRoot: "tools/acme",
          mechanism: "walker",
          symptom: "scratch-file",
          check: "scratch-files",
        },
      ],
    });
  });

  it("refuses a team's named piece left in the version 1 mechanisms folder, which holds discipline pieces only", () => {
    const file = "tools/acme/mechanisms/walker/scratch-file/scratch-files/scratch-files.ts";

    const files = pieceFilesOf({
      trackedPaths: [file],
      ruleSetRoots: [TEAM_ROOT],
      installRoot: INSTALL_ROOT,
    });

    expect(files).toEqual({
      outcome: "failed",
      error: { kind: "not-a-discipline", file, folder: "scratch-file" },
    });
  });

  it.each([
    {
      file: "tools/acme/engines/walker/Scratch_File/scratch-files/scratch-files.ts",
      folder: "walker/Scratch_File/scratch-files",
    },
    {
      file: "tools/acme/engines/walker/scratch-file/scratch-files.ts",
      folder: "walker/scratch-file",
    },
  ])(
    "refuses $file under a team's engines folder, which sits in no symptom and check folder",
    ({ file, folder }) => {
      const files = pieceFilesOf({
        trackedPaths: [file],
        ruleSetRoots: [TEAM_ROOT],
        installRoot: INSTALL_ROOT,
      });

      expect(files).toEqual({
        outcome: "failed",
        error: { kind: "not-a-named-piece", file, folder },
      });
    },
  );

  it("refuses a file under a team's engines folder for an engine Hone does not have", () => {
    const file = "tools/acme/engines/biome/scratch-file/scratch-files/scratch-files.ts";

    const files = pieceFilesOf({
      trackedPaths: [file],
      ruleSetRoots: [TEAM_ROOT],
      installRoot: INSTALL_ROOT,
    });

    expect(files).toEqual({
      outcome: "failed",
      error: { kind: "unknown-engine", file, engine: "biome" },
    });
  });

  it.each([
    "packages/hone/src/infrastructure/engines/protocol/checks/checks-runner.ts",
    "packages/hone/src/infrastructure/engines/walker/runner/runner.ts",
  ])("does not list %s, which is no piece's file", (file) => {
    const files = pieceFilesOf({
      trackedPaths: [file],
      ruleSetRoots: [INSTALL_ROOT],
      installRoot: INSTALL_ROOT,
    });

    expect(files).toEqual({ outcome: "ok", value: [] });
  });

  it.each([
    {
      file: "packages/hone/src/infrastructure/engines/walker/not-a-discipline/class-syntax.ts",
      folder: "not-a-discipline",
    },
    {
      file: "packages/hone/src/infrastructure/engines/walker/cd-14/class-syntax.ts",
      folder: "cd-14",
    },
  ])(
    "refuses the folder $folder under the audit mechanism, which is no discipline id",
    ({ file, folder }) => {
      const files = pieceFilesOf({
        trackedPaths: [file],
        ruleSetRoots: [INSTALL_ROOT],
        installRoot: INSTALL_ROOT,
      });

      expect(files).toEqual({
        outcome: "failed",
        error: { kind: "not-a-discipline", file, folder },
      });
    },
  );

  it("refuses a piece folder under an unknown mechanism", () => {
    const file = "packages/hone/src/infrastructure/engines/biome/CD-14/class-syntax.ts";

    const files = pieceFilesOf({
      trackedPaths: [file],
      ruleSetRoots: [INSTALL_ROOT],
      installRoot: INSTALL_ROOT,
    });

    expect(files).toEqual({
      outcome: "failed",
      error: { kind: "unknown-mechanism", file, mechanism: "biome" },
    });
  });
});

describe("mapImportsToPieceRefusals", () => {
  it.each([
    {
      name: "a relative import inside the piece's own folder",
      form: { form: "import-from", binding: "value" },
      text: "./nested/helper.ts",
    },
    {
      name: "a relative import of the piece's own mechanism runner",
      form: { form: "import-from", binding: "type-only" },
      text: "../runner/walker-piece.ts",
    },
    {
      name: "a relative import of the domain",
      form: { form: "import-from", binding: "type-only" },
      text: "../../../../../src/domain/values/result.ts",
    },
    {
      name: "a relative import of its own discipline's rule files",
      form: { form: "import-from", binding: "value" },
      text: "../../../../../rules/CD-14/discipline.json",
    },
    {
      name: "a relative import of the infrastructure's shared kernel",
      form: { form: "import-from", binding: "value" },
      text: "../../../kernel/jsonc-parse.ts",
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
    const classDiscipline = createDisciplineId("CD-14");
    assert(classDiscipline.outcome === "ok");

    const refusals = mapImportsToPieceRefusals({
      path,
      installRoot: INSTALL_ROOT,
      piece: {
        file: "packages/hone/src/infrastructure/engines/walker/CD-14/class-syntax.ts",
        ruleSetRoot: INSTALL_ROOT,
        mechanism: "walker",
        discipline: classDiscipline.value,
      },
      imports: [
        { ...form, position: 0, specifier: { site: "literal", text, start: 1, end: 2, line: 1 } },
      ],
      typePackages: ["typescript"],
    });

    expect(refusals).toEqual([]);
  });

  it.each([
    {
      name: "a relative import of another mechanism's piece for the same discipline",
      form: { form: "import-from", binding: "value" },
      text: "../../eslint/CD-14/cd14.ts",
      reason: "outside-piece-reach",
    },
    {
      name: "a type import of another discipline's piece in the same mechanism",
      form: { form: "import-from", binding: "type-only" },
      text: "../CD-15/no-for-of.ts",
      reason: "outside-piece-reach",
    },
    {
      name: "a type import of the records folder only the upgrade reads",
      form: { form: "import-from", binding: "type-only" },
      text: "../../../upgrade/discipline-exceptions-folder/clause-address.ts",
      reason: "outside-piece-reach",
    },
    {
      name: "a re-export of another mechanism's runner",
      form: { form: "export-from", binding: "value" },
      text: "../../eslint/runner/eslint-instance.ts",
      reason: "outside-piece-reach",
    },
    {
      name: "a side-effect import outside its reach",
      form: { form: "side-effect-import" },
      text: "../CD-15/register.ts",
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
    const classDiscipline = createDisciplineId("CD-14");
    assert(classDiscipline.outcome === "ok");

    const refusals = mapImportsToPieceRefusals({
      path,
      installRoot: INSTALL_ROOT,
      piece: {
        file: "packages/hone/src/infrastructure/engines/walker/CD-14/class-syntax.ts",
        ruleSetRoot: INSTALL_ROOT,
        mechanism: "walker",
        discipline: classDiscipline.value,
      },
      imports: [
        { ...form, position: 0, specifier: { site: "literal", text, start: 1, end: 2, line: 1 } },
      ],
      typePackages: ["typescript"],
    });

    expect(refusals).toEqual([{ specifier: text, reason }]);
  });

  it("allows a module mock whose module is computed", () => {
    const classDiscipline = createDisciplineId("CD-14");
    assert(classDiscipline.outcome === "ok");

    const refusals = mapImportsToPieceRefusals({
      path,
      installRoot: INSTALL_ROOT,
      piece: {
        file: "packages/hone/src/infrastructure/engines/walker/CD-14/class-syntax.ts",
        ruleSetRoot: INSTALL_ROOT,
        mechanism: "walker",
        discipline: classDiscipline.value,
      },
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
    const classDiscipline = createDisciplineId("CD-14");
    assert(classDiscipline.outcome === "ok");

    const refusals = mapImportsToPieceRefusals({
      path,
      installRoot: INSTALL_ROOT,
      piece: {
        file: "packages/hone/src/infrastructure/engines/walker/CD-14/class-syntax.ts",
        ruleSetRoot: INSTALL_ROOT,
        mechanism: "walker",
        discipline: classDiscipline.value,
      },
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

  it("refuses a named piece's import of its symptom's page, which is no part of its reach", () => {
    const scratchFile = createCatalogueName("scratch-file");
    assert(scratchFile.outcome === "ok");
    const scratchFiles = createCatalogueName("scratch-files");
    assert(scratchFiles.outcome === "ok");

    const refusals = mapImportsToPieceRefusals({
      path,
      installRoot: INSTALL_ROOT,
      piece: {
        file: `${TEAM_PIECE_FOLDER}/scratch-files.ts`,
        ruleSetRoot: TEAM_ROOT,
        mechanism: "walker",
        symptom: scratchFile.value,
        check: scratchFiles.value,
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
      ruleSetRoots: ["../..", "../../tests/probe-rule-set"],
      files: [
        {
          file: "../../src/infrastructure/engines/walker/CD-14/class-syntax.ts",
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
          file: "../../src/infrastructure/engines/walker/CD-14/helper.ts",
          imports: [
            {
              form: "import-from",
              binding: "type-only",
              position: 0,
              specifier: { site: "literal", text: "typescript", start: 1, end: 2, line: 1 },
            },
          ],
        },
        { file: "../../tests/probe-rule-set/mechanisms/audit/PD-1/no-tmp-files.ts", imports: [] },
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
            file: "../../src/infrastructure/engines/walker/CD-14/class-syntax.ts",
            ruleSetRoot: "../..",
            mechanism: "walker",
            discipline: "CD-14",
          },
          {
            file: "../../src/infrastructure/engines/walker/CD-14/helper.ts",
            ruleSetRoot: "../..",
            mechanism: "walker",
            discipline: "CD-14",
          },
          {
            file: "../../tests/probe-rule-set/mechanisms/audit/PD-1/no-tmp-files.ts",
            ruleSetRoot: "../../tests/probe-rule-set",
            mechanism: "walker",
            discipline: "PD-1",
          },
        ],
        refusals: [
          {
            file: "../../src/infrastructure/engines/walker/CD-14/class-syntax.ts",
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
      ruleSetRoots: ["../.."],
      files: [
        {
          file: "../../src/infrastructure/engines/walker/CD-14/class-syntax.ts",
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
          file: "../../src/infrastructure/engines/walker/CD-14/helper.ts",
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
        file: "../../src/infrastructure/engines/walker/CD-14/class-syntax.ts",
        line: 1,
        reason: "computed-import",
      },
      {
        file: "../../src/infrastructure/engines/walker/CD-14/class-syntax.ts",
        line: 2,
        reason: "computed-import",
      },
      {
        file: "../../src/infrastructure/engines/walker/CD-14/helper.ts",
        line: 3,
        reason: "computed-import",
      },
    ]);
  });

  it("fails when a piece's runner has no piece type packages file", () => {
    const findings = mapImportsToPieceFindings({
      path,
      installRoot: "../..",
      ruleSetRoots: ["../.."],
      files: [{ file: "../../src/infrastructure/engines/walker/CD-14/helper.ts", imports: [] }],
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
});
