import { assert, describe, expect, it } from "vitest";

import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { mapIdentifierToRole } from "./identifier-role.ts";

const INSTALL_ROOT = `${import.meta.dirname}/../../../../../..`;

describe("mapIdentifierToRole", () => {
  it("labels a member name and reads the value it is read off", async () => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const sourceFile = syntaxApi.createSourceFile(
      "role.test.ts",
      "order.total;",
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [statement] = sourceFile.statements;
    assert.isDefined(statement);
    assert(syntaxApi.isExpressionStatement(statement));
    assert(syntaxApi.isPropertyAccessExpression(statement.expression));
    const { expression: holder, name: member } = statement.expression;
    assert(syntaxApi.isIdentifier(holder));
    assert(syntaxApi.isIdentifier(member));

    const memberRole = mapIdentifierToRole({ syntaxApi, node: member });
    const holderRole = mapIdentifierToRole({ syntaxApi, node: holder });

    expect([memberRole, holderRole]).toEqual(["a-label", "a-read"]);
  });

  it("labels a property key and reads a shorthand property", async () => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const sourceFile = syntaxApi.createSourceFile(
      "role.test.ts",
      "const order = { total: 1, lines };",
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [statement] = sourceFile.statements;
    assert.isDefined(statement);
    assert(syntaxApi.isVariableStatement(statement));
    const [declaration] = statement.declarationList.declarations;
    assert.isDefined(declaration);
    assert.isDefined(declaration.initializer);
    assert(syntaxApi.isObjectLiteralExpression(declaration.initializer));
    const [keyed, shorthand] = declaration.initializer.properties;
    assert.isDefined(keyed);
    assert(syntaxApi.isPropertyAssignment(keyed));
    assert(syntaxApi.isIdentifier(keyed.name));
    assert.isDefined(shorthand);
    assert(syntaxApi.isShorthandPropertyAssignment(shorthand));

    const keyRole = mapIdentifierToRole({ syntaxApi, node: keyed.name });
    const shorthandRole = mapIdentifierToRole({ syntaxApi, node: shorthand.name });

    expect([keyRole, shorthandRole]).toEqual(["a-label", "a-read"]);
  });

  it("labels a destructured key and reads the name it binds from", async () => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const sourceFile = syntaxApi.createSourceFile(
      "role.test.ts",
      "const { total: sum } = order;",
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [statement] = sourceFile.statements;
    assert.isDefined(statement);
    assert(syntaxApi.isVariableStatement(statement));
    const [declaration] = statement.declarationList.declarations;
    assert.isDefined(declaration);
    assert(syntaxApi.isObjectBindingPattern(declaration.name));
    const [element] = declaration.name.elements;
    assert.isDefined(element);
    assert.isDefined(element.propertyName);
    assert(syntaxApi.isIdentifier(element.propertyName));
    assert.isDefined(declaration.initializer);
    assert(syntaxApi.isIdentifier(declaration.initializer));

    const keyRole = mapIdentifierToRole({ syntaxApi, node: element.propertyName });
    const sourceRole = mapIdentifierToRole({ syntaxApi, node: declaration.initializer });

    expect([keyRole, sourceRole]).toEqual(["a-label", "a-read"]);
  });
});
