import { assert, describe, expect, it } from "vitest";

import { defaultTypeScriptModules } from "../toolchain/typescript-parse.ts";
import { sourceBindingsOf, sourceBindingsPerFile, sourceValueLookupOf } from "./source-bindings.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

describe("sourceValueLookupOf", () => {
  it("ignores a global declaration supplied inside an ambient module block", () => {
    const sourceFile = SYNTAX_API.createSourceFile(
      "src/a.ts",
      "export {};\ndeclare global { var console: LogPort; }\nconsole();",
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const use = sourceFile.statements[2];
    assert.isDefined(use);
    assert(SYNTAX_API.isExpressionStatement(use));
    assert(SYNTAX_API.isCallExpression(use.expression));

    const lookup = sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile });
    const declarations = lookup(use.expression.expression);

    expect(declarations).toEqual([]);
  });

  it.each(["src/a.js", "src/a.mjs"])("finds the import a name in %s comes from", (fileName) => {
    const sourceFile = SYNTAX_API.createSourceFile(
      fileName,
      'import { join } from "node:path";\njoin(dir, "a");\n',
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [importStatement, use] = sourceFile.statements;
    assert.isDefined(importStatement);
    assert(SYNTAX_API.isImportDeclaration(importStatement));
    const { importClause } = importStatement;
    assert.isDefined(importClause);
    const { namedBindings } = importClause;
    assert.isDefined(namedBindings);
    assert(SYNTAX_API.isNamedImports(namedBindings));
    assert.isDefined(use);
    assert(SYNTAX_API.isExpressionStatement(use));
    assert(SYNTAX_API.isCallExpression(use.expression));

    const lookup = sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile });
    const declarations = lookup(use.expression.expression);

    expect(declarations).toEqual([namedBindings.elements[0]]);
  });

  it("treats declarations from a TypeScript declaration file as ambient", () => {
    const sourceFile = SYNTAX_API.createSourceFile(
      "src/runtime.d.ts",
      "export const port: object;",
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = sourceFile.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isVariableStatement(statement));
    const [declaration] = statement.declarationList.declarations;
    assert.isDefined(declaration);

    const lookup = sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile });
    const declarations = lookup(declaration.name);

    expect(declarations).toEqual([]);
  });

  it("retains declarations that supply local values", () => {
    const sourceFile = SYNTAX_API.createSourceFile(
      "src/a.ts",
      "declare const ambient: string;\nconst local = 1;",
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [ambientStatement, localStatement] = sourceFile.statements;
    assert.isDefined(ambientStatement);
    assert(SYNTAX_API.isVariableStatement(ambientStatement));
    assert.isDefined(localStatement);
    assert(SYNTAX_API.isVariableStatement(localStatement));
    const [ambient] = ambientStatement.declarationList.declarations;
    const [local] = localStatement.declarationList.declarations;
    assert.isDefined(ambient);
    assert.isDefined(local);

    const lookup = sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile });
    const ambientDeclarations = lookup(ambient.name);
    const localDeclarations = lookup(local.name);

    expect(ambientDeclarations).toEqual([]);
    expect(localDeclarations).toEqual([local]);
  });

  it.each([
    'import type { console } from "./ports";\nconsole();',
    'import { type console } from "./ports";\nconsole();',
    'import type console = require("./ports");\nconsole();',
  ])("ignores the type-only binding in %s", (source) => {
    const sourceFile = SYNTAX_API.createSourceFile(
      "src/a.ts",
      source,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const use = sourceFile.statements[1];
    assert.isDefined(use);
    assert(SYNTAX_API.isExpressionStatement(use));
    assert(SYNTAX_API.isCallExpression(use.expression));

    const lookup = sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile });
    const declarations = lookup(use.expression.expression);

    expect(declarations).toEqual([]);
  });

  it.each([
    "interface console {}\nconst console = available;\nconsole();",
    "type console = object;\nconst console = available;\nconsole();",
  ])("retains the local value beside %s", (source) => {
    const sourceFile = SYNTAX_API.createSourceFile(
      "src/a.ts",
      source,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const bindingStatement = sourceFile.statements[1];
    const use = sourceFile.statements[2];
    assert.isDefined(bindingStatement);
    assert(SYNTAX_API.isVariableStatement(bindingStatement));
    assert.isDefined(use);
    assert(SYNTAX_API.isExpressionStatement(use));
    assert(SYNTAX_API.isCallExpression(use.expression));

    const lookup = sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile });
    const declarations = lookup(use.expression.expression);

    expect(declarations).toEqual([bindingStatement.declarationList.declarations[0]]);
  });
});

describe("sourceBindingsOf", () => {
  it("resolves an import in the parsed file and leaves an ambient call unbound", () => {
    const sourceFile = SYNTAX_API.createSourceFile(
      "src/a.test.ts",
      'import { test } from "vitest";\ntest();\nsuite();',
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const importedCall = sourceFile.statements[1];
    const ambientCall = sourceFile.statements[2];
    assert.isDefined(importedCall);
    assert(SYNTAX_API.isExpressionStatement(importedCall));
    assert.isDefined(ambientCall);
    assert(SYNTAX_API.isExpressionStatement(ambientCall));
    assert(SYNTAX_API.isCallExpression(importedCall.expression));
    assert(SYNTAX_API.isCallExpression(ambientCall.expression));

    const bindings = sourceBindingsOf({ syntaxApi: SYNTAX_API, sourceFile });
    const imported = bindings.getSymbolAtLocation(importedCall.expression.expression);
    const ambient = bindings.getSymbolAtLocation(ambientCall.expression.expression);
    assert.isDefined(imported);
    const importedName = imported.getName();

    expect(importedName).toBe("test");
    expect(ambient).toBeUndefined();
  });

  it("resolves the value in a shorthand property instead of the property declaration", () => {
    const sourceFile = SYNTAX_API.createSourceFile(
      "src/a.ts",
      "const present = 1;\nconst a = { present };\nconst b = { globalThis };",
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [bound, local, ambient] = sourceFile.statements;
    assert.isDefined(bound);
    assert(SYNTAX_API.isVariableStatement(bound));
    const [boundDeclaration] = bound.declarationList.declarations;
    assert.isDefined(boundDeclaration);
    assert.isDefined(local);
    assert(SYNTAX_API.isVariableStatement(local));
    assert.isDefined(ambient);
    assert(SYNTAX_API.isVariableStatement(ambient));
    const [localDeclaration] = local.declarationList.declarations;
    const [ambientDeclaration] = ambient.declarationList.declarations;
    assert.isDefined(localDeclaration);
    assert.isDefined(ambientDeclaration);
    const first = localDeclaration.initializer;
    const second = ambientDeclaration.initializer;
    assert.isDefined(first);
    assert(SYNTAX_API.isObjectLiteralExpression(first));
    assert.isDefined(second);
    assert(SYNTAX_API.isObjectLiteralExpression(second));
    const present = first.properties[0];
    const global = second.properties[0];
    assert.isDefined(present);
    assert(SYNTAX_API.isShorthandPropertyAssignment(present));
    assert.isDefined(global);
    assert(SYNTAX_API.isShorthandPropertyAssignment(global));

    const lookup = sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile });
    const presentDeclarations = lookup(present.name);
    const globalDeclarations = lookup(global.name);

    expect(presentDeclarations).toEqual([boundDeclaration]);
    expect(globalDeclarations).toEqual([]);
  });
});

describe("sourceBindingsPerFile", () => {
  it("binds each parsed file once and keeps other files apart", () => {
    const first = SYNTAX_API.createSourceFile(
      "src/a.test.ts",
      "test();",
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const second = SYNTAX_API.createSourceFile(
      "src/b.test.ts",
      "test();",
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const bindingsOf = sourceBindingsPerFile();

    const firstBindings = bindingsOf({ syntaxApi: SYNTAX_API, sourceFile: first });
    const firstAgain = bindingsOf({ syntaxApi: SYNTAX_API, sourceFile: first });
    const secondBindings = bindingsOf({ syntaxApi: SYNTAX_API, sourceFile: second });

    expect(firstAgain).toBe(firstBindings);
    expect(secondBindings).not.toBe(firstBindings);
  });
});
