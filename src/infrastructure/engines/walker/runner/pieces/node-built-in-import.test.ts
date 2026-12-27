import { describe, expect, it } from "vitest";

import { defaultTypeScriptModules } from "../toolchain/typescript-parse.ts";
import { type BuiltInImport, builtInImportOf, type NodeBuiltIn } from "./node-built-in-import.ts";
import { sourceValueLookupOf } from "./source-bindings.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

const readImportOfLastUse = (request: {
  readonly source: string;
  readonly builtIn: NodeBuiltIn;
}): BuiltInImport | undefined => {
  const sourceFile = SYNTAX_API.createSourceFile(
    "src/a.ts",
    request.source,
    SYNTAX_API.ScriptTarget.Latest,
    true,
  );
  const statements = sourceFile.getChildAt(0, sourceFile);
  const use = statements.getChildAt(statements.getChildCount(sourceFile) - 1, sourceFile);
  return builtInImportOf({
    syntaxApi: SYNTAX_API,
    identifier: use.getChildAt(0, sourceFile),
    declarationsOf: sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile }),
    builtIn: request.builtIn,
  });
};

describe("builtInImportOf", () => {
  it.each([
    'import nodeCrypto from "node:crypto";\nnodeCrypto;',
    'import { default as nodeCrypto } from "crypto";\nnodeCrypto;',
    'import nodeCrypto = require("crypto");\nnodeCrypto;',
    'const nodeCrypto = require("node:crypto");\nnodeCrypto;',
  ])("names the whole module bound in %s", (source) => {
    const imported = readImportOfLastUse({ source, builtIn: "crypto" });

    expect(imported).toEqual({ kind: "module" });
  });

  it("names a namespace import", () => {
    const imported = readImportOfLastUse({
      source: 'import * as nodeCrypto from "crypto";\nnodeCrypto;',
      builtIn: "crypto",
    });

    expect(imported).toEqual({ kind: "namespace" });
  });

  it("names the export behind an aliased named import", () => {
    const imported = readImportOfLastUse({
      source: 'import { randomUUID as newId } from "node:crypto";\nnewId;',
      builtIn: "crypto",
    });

    expect(imported).toEqual({ kind: "named", name: "randomUUID" });
  });

  it.each([
    'const require = injectedLoader;\nconst nodeCrypto = require("node:crypto");\nnodeCrypto;',
    'import nodeCrypto from "./crypto";\nnodeCrypto;',
    'import nodeCrypto from "node:process";\nnodeCrypto;',
    "const nodeCrypto = provided;\nnodeCrypto;",
    "nodeCrypto;",
  ])("finds no Node crypto binding in %s", (source) => {
    const imported = readImportOfLastUse({ source, builtIn: "crypto" });

    expect(imported).toBeUndefined();
  });
});
