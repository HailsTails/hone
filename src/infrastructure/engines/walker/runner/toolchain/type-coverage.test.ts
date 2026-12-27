import { assert, describe, expect, it, vi } from "vitest";

import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { createReadCaseCoverage, createReadRepositoryCoverage } from "./type-coverage.ts";
import { defaultTypeScriptModules } from "./typescript-parse.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

describe("createReadCaseCoverage", () => {
  it("reads a case's types against the language's own library", () => {
    const file = repoPathSchema.parse("src/a.ts");
    const readTypeCoverage = createReadCaseCoverage({
      syntaxApi: SYNTAX_API,
      root: "/repository",
      caseFiles: [{ fileName: file, source: 'const [name] = ["a"].slice();\n' }],
    });

    const { covered, uncovered } = readTypeCoverage({ files: [file] });

    const [coverage] = covered;
    assert.isDefined(coverage);
    const { files, createTypeProgram } = coverage;
    const typeProgram = createTypeProgram();
    assert(typeProgram.outcome === "ok");
    const tree = typeProgram.value.readTree({ file });
    assert(tree !== undefined);
    const [statement] = tree.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isVariableStatement(statement));
    const [declaration] = statement.declarationList.declarations;
    assert.isDefined(declaration);
    const { name } = declaration;
    assert(SYNTAX_API.isArrayBindingPattern(name));
    const checker = typeProgram.value.program.getTypeChecker();
    const [element] = name.elements;
    assert.isDefined(element);
    const type = checker.typeToString(checker.getTypeAtLocation(element));

    expect({ files, uncovered, type }).toEqual({
      files: [file],
      uncovered: [],
      type: "string | undefined",
    });
  });

  it("reads an optional field as absent or set, and never as set to undefined", () => {
    const file = repoPathSchema.parse("src/a.ts");
    const readTypeCoverage = createReadCaseCoverage({
      syntaxApi: SYNTAX_API,
      root: "/repository",
      caseFiles: [
        {
          fileName: file,
          source: "export const step: { done?: false } = { done: undefined };\n",
        },
      ],
    });
    const { covered } = readTypeCoverage({ files: [file] });
    const [coverage] = covered;
    assert.isDefined(coverage);
    const typeProgram = coverage.createTypeProgram();
    assert(typeProgram.outcome === "ok");
    const { program } = typeProgram.value;

    const problems = program.getSemanticDiagnostics(program.getSourceFile("/repository/src/a.ts"));

    expect(problems).toHaveLength(1);
  });

  it("reads a case's file with the types its alongside file declares, and each file's own tree", () => {
    const file = repoPathSchema.parse("src/a.ts");
    const alongside = repoPathSchema.parse("src/orders/save.ts");
    const readTypeCoverage = createReadCaseCoverage({
      syntaxApi: SYNTAX_API,
      root: "/repository",
      caseFiles: [
        {
          fileName: file,
          source: 'import { saved } from "./orders/save.ts";\nexport const found = saved;\n',
        },
        { fileName: alongside, source: "export const saved: string = String(1);\n" },
      ],
    });
    const { covered } = readTypeCoverage({ files: [file, alongside] });
    const [coverage] = covered;
    assert.isDefined(coverage);
    const typeProgram = coverage.createTypeProgram();
    assert(typeProgram.outcome === "ok");
    const { program, readTree } = typeProgram.value;
    const tree = readTree({ file });
    assert(tree !== undefined);
    const [, statement] = tree.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isVariableStatement(statement));
    const [declaration] = statement.declarationList.declarations;
    assert.isDefined(declaration);
    const { name } = declaration;
    const alongsideTree = readTree({ file: alongside });
    assert(alongsideTree !== undefined);
    const checker = program.getTypeChecker();

    const type = checker.typeToString(checker.getTypeAtLocation(name));

    expect(type).toBe("string");
    expect(alongsideTree.text).toBe("export const saved: string = String(1);\n");
  });
});

describe("createReadRepositoryCoverage", () => {
  it("covers no file where the repository holds no tsconfig", () => {
    const file = repoPathSchema.parse("src/a.ts");
    const readTypeCoverage = createReadRepositoryCoverage({
      syntaxApi: SYNTAX_API,
      repoRoot: absolutePathSchema.parse(`${import.meta.dirname}/no-repository-here`),
    });

    const coverage = readTypeCoverage({ files: [file] });

    expect(coverage).toEqual({ covered: [], uncovered: [file] });
  });

  it("puts tsconfigs that parse files alike together, so their programs can share them", () => {
    const files = [
      repoPathSchema.parse("web/a.ts"),
      repoPathSchema.parse("api/a.ts"),
      repoPathSchema.parse("app/a.ts"),
    ];
    const createConfig = (request: { readonly file: string; readonly target: number }) => ({
      fileNames: [`/repository/${request.file}`],
      options: { target: request.target },
      errors: [],
    });
    const { ES2020, ES2022 } = SYNTAX_API.ScriptTarget;
    const configs = new Map([
      ["/repository/web/tsconfig.json", createConfig({ file: "web/a.ts", target: ES2020 })],
      ["/repository/api/tsconfig.json", createConfig({ file: "api/a.ts", target: ES2022 })],
      ["/repository/app/tsconfig.json", createConfig({ file: "app/a.ts", target: ES2020 })],
    ]);
    const readTypeCoverage = createReadRepositoryCoverage({
      repoRoot: absolutePathSchema.parse("/repository"),
      syntaxApi: {
        ...SYNTAX_API,
        getParsedCommandLineOfConfigFile: (path) => configs.get(path),
      },
    });

    const { covered } = readTypeCoverage({ files });

    expect(covered).toEqual([
      { files: ["web/a.ts"], createTypeProgram: expect.any(Function) },
      { files: ["app/a.ts"], createTypeProgram: expect.any(Function) },
      { files: ["api/a.ts"], createTypeProgram: expect.any(Function) },
    ]);
  });

  it("names the tsconfig whose program TypeScript stopped on, and why", () => {
    const file = repoPathSchema.parse("a.ts");
    const readTypeCoverage = createReadRepositoryCoverage({
      repoRoot: absolutePathSchema.parse("/repository"),
      syntaxApi: {
        ...SYNTAX_API,
        getParsedCommandLineOfConfigFile: () => ({
          fileNames: ["/repository/a.ts"],
          options: {},
          errors: [],
        }),
        createCompilerHost: vi
          .fn<typeof SYNTAX_API.createCompilerHost>()
          .mockThrow(new Error("Debug Failure")),
      },
    });

    const { covered } = readTypeCoverage({ files: [file] });

    const [coverage] = covered;
    assert.isDefined(coverage);
    const typeProgram = coverage.createTypeProgram();

    expect(typeProgram).toEqual({
      outcome: "failed",
      error: {
        reason: "program-failed",
        stop: {
          kind: "typescript-threw",
          tsconfig: "tsconfig.json",
          thrown: { kind: "parser-text", parser: "typescript", text: "Debug Failure" },
        },
        files: 1,
      },
    });
  });

  it("names what TypeScript said when it refused a tsconfig", () => {
    const file = repoPathSchema.parse("a.ts");
    const readTypeCoverage = createReadRepositoryCoverage({
      repoRoot: absolutePathSchema.parse("/repository"),
      syntaxApi: {
        ...SYNTAX_API,
        getParsedCommandLineOfConfigFile: () => ({
          fileNames: ["/repository/a.ts"],
          options: {},
          errors: [
            {
              category: SYNTAX_API.DiagnosticCategory.Error,
              code: 5023,
              file: undefined,
              start: undefined,
              length: undefined,
              messageText: "Unknown compiler option 'strickt'.",
            },
          ],
        }),
      },
    });

    const { covered } = readTypeCoverage({ files: [file] });

    const [coverage] = covered;
    assert.isDefined(coverage);
    const typeProgram = coverage.createTypeProgram();

    expect(typeProgram).toEqual({
      outcome: "failed",
      error: {
        reason: "tsconfig-invalid",
        tsconfig: "tsconfig.json",
        refusal: {
          kind: "parser-text",
          parser: "typescript",
          text: "Unknown compiler option 'strickt'.",
        },
        files: 1,
      },
    });
  });

  it("names a tsconfig TypeScript could no longer read when it built the program", () => {
    const file = repoPathSchema.parse("a.ts");
    const parse = vi
      .fn<typeof SYNTAX_API.getParsedCommandLineOfConfigFile>()
      .mockReturnValueOnce({ fileNames: ["/repository/a.ts"], options: {}, errors: [] })
      .mockReturnValue(undefined);
    const readTypeCoverage = createReadRepositoryCoverage({
      repoRoot: absolutePathSchema.parse("/repository"),
      syntaxApi: { ...SYNTAX_API, getParsedCommandLineOfConfigFile: parse },
    });

    const { covered } = readTypeCoverage({ files: [file] });

    const [coverage] = covered;
    assert.isDefined(coverage);
    const typeProgram = coverage.createTypeProgram();

    expect(typeProgram).toEqual({
      outcome: "failed",
      error: {
        reason: "tsconfig-invalid",
        tsconfig: "tsconfig.json",
        refusal: { kind: "tsconfig-unparsed" },
        files: 1,
      },
    });
  });
});
