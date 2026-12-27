import { assert, describe, expect, it, vi } from "vitest";

import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import { FIRST_EDITION } from "../../../content-files/edition.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { observeTypedFiles } from "./observe-typed-files.ts";
import type { PieceHit, WalkerFile } from "./pieces/walker-piece.ts";
import type { PreparedWalkerPiece } from "./prepare-walker-pieces.ts";
import { createReadCaseCoverage, type ReadTypeCoverage } from "./toolchain/type-coverage.ts";
import { defaultTypeScriptModules } from "./toolchain/typescript-parse.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

const FILE = repoPathSchema.parse("src/a.ts");

const READ_FILE: WalkerFile = { file: FILE, readText: () => ({ outcome: "ok", value: "" }) };

const BINDING: CheckBinding = {
  address: "example#first",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/piece",
  settingValues: {},
  edition: FIRST_EDITION,
  settings: { module: "check.ts", types: "read" },
};

const FIRST_LINE: PieceHit = {
  check: "example#first",
  anchor: { line: 1, column: 0 },
  snippet: "one",
};

const SECOND_LINE: PieceHit = { ...FIRST_LINE, anchor: { line: 2, column: 0 }, snippet: "two" };

const readCaseCoverage = createReadCaseCoverage({
  syntaxApi: SYNTAX_API,
  root: "/repository",
  caseFiles: [{ fileName: FILE, source: "export const one = 1;\nexport const two = `${one}`;\n" }],
});

const TYPED: PreparedWalkerPiece = {
  typeNeed: "needs-types",
  modulePath: "/install/piece/check.ts",
  bindings: [BINDING],
  check: {
    createFileCheck: () => ({
      outcome: "ok",
      value: { kind: "typed", mapTypesToHits: () => [SECOND_LINE, FIRST_LINE] },
    }),
    readHits: () => ({ outcome: "ok", value: [] }),
  },
};

describe("observeTypedFiles", () => {
  it("hands a piece the file's program, tree and anchors, and orders its hits by place", () => {
    const mapTypesToHits = vi.fn().mockReturnValue([SECOND_LINE, FIRST_LINE]);

    const observed = observeTypedFiles({
      files: [READ_FILE],
      pieces: [
        {
          ...TYPED,
          check: {
            ...TYPED.check,
            createFileCheck: () => ({
              outcome: "ok",
              value: { kind: "typed", mapTypesToHits },
            }),
          },
        },
      ],
      bindings: [BINDING],
      readTypeCoverage: readCaseCoverage,
      typedChecks: undefined,
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [
          { ...FIRST_LINE, file: FILE },
          { ...SECOND_LINE, file: FILE },
        ],
        measured: [{ check: "example#first", file: FILE }],
        inapplicable: [],
        withoutTypes: [],
      },
    });
    expect(mapTypesToHits.mock.calls).toEqual([
      [
        {
          program: expect.any(Object),
          sourceFile: expect.any(Object),
          createAnchor: expect.any(Function),
        },
      ],
    ]);
  });

  it("reads no coverage when every piece skips the file", () => {
    const readTypeCoverage = vi.fn<ReadTypeCoverage>();

    const observed = observeTypedFiles({
      files: [READ_FILE],
      pieces: [
        {
          ...TYPED,
          check: {
            ...TYPED.check,
            createFileCheck: () => ({ outcome: "ok", value: { kind: "skipped" } }),
          },
        },
      ],
      bindings: [BINDING],
      readTypeCoverage,
      typedChecks: undefined,
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [],
        measured: [],
        inapplicable: [{ check: "example#first", file: FILE }],
        withoutTypes: [],
      },
    });
    expect(readTypeCoverage).not.toHaveBeenCalled();
  });

  it("names a file no tsconfig covers and a tsconfig it can't use, and measures neither", () => {
    const other = repoPathSchema.parse("src/b.ts");
    const readOther: WalkerFile = { ...READ_FILE, file: other };
    const refusal = {
      reason: "tsconfig-invalid",
      tsconfig: repoPathSchema.parse("tsconfig.json"),
      refusal: {
        kind: "parser-text",
        parser: "typescript",
        text: "Unknown compiler option 'strickt'.",
      },
      files: 1,
    } as const;

    const observed = observeTypedFiles({
      files: [READ_FILE, readOther],
      pieces: [TYPED],
      bindings: [BINDING],
      readTypeCoverage: () => ({
        covered: [
          { files: [FILE], createTypeProgram: () => ({ outcome: "failed", error: refusal }) },
        ],
        uncovered: [other],
      }),
      typedChecks: undefined,
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [],
        measured: [],
        inapplicable: [],
        withoutTypes: [{ reason: "no-tsconfig", file: other }, refusal],
      },
    });
  });

  it("gives the hits in the order of the files, whichever program is built first", () => {
    const other = repoPathSchema.parse("src/b.ts");
    const readOther: WalkerFile = { ...READ_FILE, file: other };
    const createTypeProgram = vi.fn().mockReturnValue({
      outcome: "ok",
      value: { program: {}, readTree: () => ({}) },
    });

    const observed = observeTypedFiles({
      files: [READ_FILE, readOther],
      pieces: [TYPED],
      bindings: [BINDING],
      readTypeCoverage: () => ({
        covered: [
          { files: [other], createTypeProgram },
          { files: [FILE], createTypeProgram },
        ],
        uncovered: [],
      }),
      typedChecks: undefined,
    });

    expect(observed).toHaveProperty("value.hits", [
      { ...FIRST_LINE, file: FILE },
      { ...SECOND_LINE, file: FILE },
      { ...FIRST_LINE, file: other },
      { ...SECOND_LINE, file: other },
    ]);
  });

  it("leaves the files unmeasured, with nothing to fix, when another run reads the types", () => {
    const readTypeCoverage = vi.fn<ReadTypeCoverage>();

    const observed = observeTypedFiles({
      files: [READ_FILE],
      pieces: [TYPED],
      bindings: [BINDING],
      readTypeCoverage,
      typedChecks: "elsewhere",
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: { hits: [], measured: [], inapplicable: [], withoutTypes: [] },
    });
    expect(readTypeCoverage).not.toHaveBeenCalled();
  });

  it("refuses a piece that says it reads types and answers without them", () => {
    const observed = observeTypedFiles({
      files: [READ_FILE],
      pieces: [
        {
          ...TYPED,
          check: {
            ...TYPED.check,
            createFileCheck: () => ({ outcome: "ok", value: { kind: "complete", hits: [] } }),
          },
        },
      ],
      bindings: [BINDING],
      readTypeCoverage: readCaseCoverage,
      typedChecks: undefined,
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: "/install/piece",
        detail: { kind: "untyped-answer-with-types", answered: "complete" },
      },
    });
  });

  it("fails with the failure a piece gives for a file", () => {
    const error = { kind: "file-unparseable", file: FILE, detail: "unexpected token" } as const;

    const observed = observeTypedFiles({
      files: [READ_FILE],
      pieces: [
        {
          ...TYPED,
          check: { ...TYPED.check, createFileCheck: () => ({ outcome: "failed", error }) },
        },
      ],
      bindings: [BINDING],
      readTypeCoverage: readCaseCoverage,
      typedChecks: undefined,
    });

    expect(observed).toEqual({ outcome: "failed", error });
  });

  it("fails as the tool's own when reading the coverage throws", () => {
    const observed = observeTypedFiles({
      files: [READ_FILE],
      pieces: [TYPED],
      bindings: [BINDING],
      readTypeCoverage: () => assert.fail("no compiler"),
      typedChecks: undefined,
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "parser-text", parser: "typescript", text: "no compiler" },
      },
    });
  });

  it("fails as the tool's own when building a covered program throws", () => {
    const observed = observeTypedFiles({
      files: [READ_FILE],
      pieces: [TYPED],
      bindings: [BINDING],
      readTypeCoverage: ({ files }) => ({
        covered: [{ files, createTypeProgram: () => assert.fail("no program") }],
        uncovered: [],
      }),
      typedChecks: undefined,
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "parser-text", parser: "typescript", text: "no program" },
      },
    });
  });

  it("fails as the tool's own when a program holds no tree for a file it covers", () => {
    const program = SYNTAX_API.createProgram({ rootNames: [], options: {} });

    const observed = observeTypedFiles({
      files: [READ_FILE],
      pieces: [TYPED],
      bindings: [BINDING],
      readTypeCoverage: ({ files }) => ({
        covered: [
          {
            files,
            createTypeProgram: () => ({
              outcome: "ok",
              value: { program, readTree: () => undefined },
            }),
          },
        ],
        uncovered: [],
      }),
      typedChecks: undefined,
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "file-outside-program", file: FILE },
      },
    });
  });
});
