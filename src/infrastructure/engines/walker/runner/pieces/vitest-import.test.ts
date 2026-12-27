import { assert, describe, expect, it } from "vitest";

import { defaultTypeScriptModules } from "../toolchain/typescript-parse.ts";
import { vitestImportedNameOf } from "./vitest-import.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

describe("vitestImportedNameOf", () => {
  it("names default and namespace value imports", () => {
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      'import defaults, * as vite from "vitest";',
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isImportDeclaration(statement));
    const clause = statement.importClause;
    assert.isDefined(clause);
    const namespace = clause.namedBindings;
    assert.isDefined(namespace);

    const defaultName = vitestImportedNameOf({ syntaxApi: SYNTAX_API, node: clause });
    const namespaceName = vitestImportedNameOf({ syntaxApi: SYNTAX_API, node: namespace });

    expect(defaultName).toBe("default");
    expect(namespaceName).toBe("*");
  });

  it.each([
    ['import { assert as verify } from "vitest";', "assert"],
    ['import { type assert } from "vitest";', undefined],
    ['import type { assert } from "vitest";', undefined],
    ['import { assert } from "node:assert";', undefined],
  ])("reads the value import in %s", (text, expected) => {
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isImportDeclaration(statement));
    const clause = statement.importClause;
    assert.isDefined(clause);
    const bindings = clause.namedBindings;
    assert.isDefined(bindings);
    assert(SYNTAX_API.isNamedImports(bindings));
    const [node] = bindings.elements;
    assert.isDefined(node);

    const importedName = vitestImportedNameOf({ syntaxApi: SYNTAX_API, node });

    expect(importedName).toBe(expected);
  });
});
