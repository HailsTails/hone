import { assert, describe, expect, it } from "vitest";

import { defaultTypeScriptModules } from "../../runner/toolchain/typescript-parse.ts";
import { mapAccessToHeldMember, mapPatternElementToPath } from "./member-path.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

describe("mapAccessToHeldMember", () => {
  it.each([
    { text: "store.read;", member: "read" },
    { text: 'store["read"];', member: "read" },
    { text: "store[1];", member: "1" },
    { text: "store[name];", member: "[]" },
    { text: "store[next()];", member: "[]" },
  ])("names the member $text reads", ({ text, member }) => {
    const source = SYNTAX_API.createSourceFile(
      "input.tsx",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));

    const held = mapAccessToHeldMember({ syntaxApi: SYNTAX_API, node: statement.expression });

    assert.isDefined(held);
    const holder = held.holder.getText();

    expect(held.member).toBe(member);
    expect(holder).toBe("store");
  });

  it("finds no member in a call", () => {
    const text = "store();";
    const source = SYNTAX_API.createSourceFile(
      "input.tsx",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));

    const held = mapAccessToHeldMember({ syntaxApi: SYNTAX_API, node: statement.expression });

    expect(held).toBeUndefined();
  });
});

describe("mapPatternElementToPath", () => {
  it.each([
    { text: "const { read } = store;", position: 0, path: ["read", "all"] },
    { text: "const { read: find } = store;", position: 0, path: ["read", "all"] },
    { text: "const { [name]: find } = store;", position: 0, path: ["[]", "all"] },
    { text: "const { read, ...rest } = store;", position: 1, path: ["all"] },
    { text: "const [first, second] = store;", position: 1, path: ["1", "all"] },
  ])("places a member of the name at $position in $text", ({ text, position, path }) => {
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isVariableStatement(statement));
    const [declaration] = statement.declarationList.declarations;
    assert.isDefined(declaration);
    assert(!SYNTAX_API.isIdentifier(declaration.name));
    const element = declaration.name.elements[position];
    assert.isDefined(element);

    const placed = mapPatternElementToPath({
      syntaxApi: SYNTAX_API,
      node: element,
      members: ["all"],
    });

    expect(placed).toEqual(path);
  });

  it.each([
    { members: ["0", "read"], path: ["2", "read"] },
    { members: ["[]", "read"], path: ["[]", "read"] },
    { members: ["length"], path: ["length"] },
    { members: [], path: [] },
  ])("places $members of the rest of a list at $path of the list", ({ members, path }) => {
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      "const [first, second, ...others] = stores;",
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isVariableStatement(statement));
    const [declaration] = statement.declarationList.declarations;
    assert.isDefined(declaration);
    assert(SYNTAX_API.isArrayBindingPattern(declaration.name));
    const others = declaration.name.elements[2];
    assert.isDefined(others);

    const placed = mapPatternElementToPath({ syntaxApi: SYNTAX_API, node: others, members });

    expect(placed).toEqual(path);
  });
});
