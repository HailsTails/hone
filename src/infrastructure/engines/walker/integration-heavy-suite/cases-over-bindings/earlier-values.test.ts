import { assert, describe, expect, it } from "vitest";

import { sourceValueLookupOf } from "../../runner/pieces/source-bindings.ts";
import { defaultTypeScriptModules } from "../../runner/toolchain/typescript-parse.ts";
import { mapValueToEarlierValues } from "./earlier-values.ts";
import { COMPUTED_MEMBER } from "./member-path.ts";
import { createValueSources } from "./value-sources.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

describe("mapValueToEarlierValues", () => {
  it.each([
    { text: "store.write;", node: "store", members: ["write", "read"] },
    { text: "createStore();", node: "createStore", members: ["()", "read"] },
    { text: "new Store();", node: "Store", members: ["()", "read"] },
    { text: "Promise.all(stores);", node: "stores", members: ["read"] },
    { text: "({ write: first, read: second });", node: "second", members: [] },
    { text: "ready && second;", node: "second", members: ["read"] },
    { text: "(cached = second);", node: "second", members: ["read"] },
    { text: "store;\nlet store;\n", node: "store", members: ["read"] },
    { text: "({ read });", node: "read", members: [] },
    { text: "({ read() {} });", node: "read() {}", members: [] },
    { text: "({ read: first, read: second });", node: "second", members: [] },
    { text: "({ ...first, read: second });", node: "second", members: [] },
    { text: "Promise.race(stores);", node: "Promise.race", members: ["()", "read"] },
    { text: "other.all(stores);", node: "other.all", members: ["()", "read"] },
  ])("follows the read member of $text to $node", ({ text, node, members }) => {
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));
    const readDeclarations = sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source });

    const [earlier, ...others] = mapValueToEarlierValues({
      syntaxApi: SYNTAX_API,
      sources: createValueSources({ syntaxApi: SYNTAX_API, sourceFile: source, readDeclarations }),
      traced: { node: statement.expression, members: ["read"] },
    });

    assert.isDefined(earlier);
    const written = earlier.node.getText();

    expect(written).toBe(node);
    expect(earlier.members).toEqual(members);
    expect(others).toEqual([]);
  });

  it.each([
    { text: "({ read: first, ...second });", nodes: ["first", "second"], members: [[], ["read"]] },
    { text: "first ?? second;", nodes: ["first", "second"], members: [["read"], ["read"]] },
    { text: "first || second;", nodes: ["first", "second"], members: [["read"], ["read"]] },
    { text: "ready ? first : second;", nodes: ["first", "second"], members: [["read"], ["read"]] },
    { text: "(cached ??= second);", nodes: ["cached", "second"], members: [["read"], ["read"]] },
    { text: "(cached ||= second);", nodes: ["cached", "second"], members: [["read"], ["read"]] },
  ])("follows the read member of $text to $nodes", ({ text, nodes, members }) => {
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));
    const readDeclarations = sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source });

    const [first, second, ...others] = mapValueToEarlierValues({
      syntaxApi: SYNTAX_API,
      sources: createValueSources({ syntaxApi: SYNTAX_API, sourceFile: source, readDeclarations }),
      traced: { node: statement.expression, members: ["read"] },
    });

    assert.isDefined(first);
    assert.isDefined(second);
    const written = [first.node.getText(), second.node.getText()];

    expect(written).toEqual(nodes);
    expect([first.members, second.members]).toEqual(members);
    expect(others).toEqual([]);
  });

  it.each([
    { text: "first + second;" },
    { text: "() => createStore();" },
    { text: "({ write: first });" },
  ])("follows the read member of $text no further", ({ text }) => {
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));
    const readDeclarations = sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source });

    const earlier = mapValueToEarlierValues({
      syntaxApi: SYNTAX_API,
      sources: createValueSources({
        syntaxApi: SYNTAX_API,
        sourceFile: source,
        readDeclarations,
      }),
      traced: { node: statement.expression, members: ["read"] },
    });

    expect(earlier).toEqual([]);
  });

  it("follows a member written in shorthand to the name it is held under", () => {
    const text = "({ read });";
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));
    const readDeclarations = sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source });

    const [earlier] = mapValueToEarlierValues({
      syntaxApi: SYNTAX_API,
      sources: createValueSources({ syntaxApi: SYNTAX_API, sourceFile: source, readDeclarations }),
      traced: { node: statement.expression, members: ["read"] },
    });

    assert.isDefined(earlier);
    const { kind } = earlier.node;

    expect(kind).toBe(SYNTAX_API.SyntaxKind.Identifier);
  });

  it("follows a member picked by a variable to every member with a computed name", () => {
    const text = "({ [admin]: first, [guest]: second, other: third });";
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));
    const readDeclarations = sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source });

    const [first, second, ...others] = mapValueToEarlierValues({
      syntaxApi: SYNTAX_API,
      sources: createValueSources({ syntaxApi: SYNTAX_API, sourceFile: source, readDeclarations }),
      traced: { node: statement.expression, members: [COMPUTED_MEMBER, "read"] },
    });

    assert.isDefined(first);
    assert.isDefined(second);
    const written = { first: first.node.getText(), second: second.node.getText() };

    expect(written).toEqual({ first: "first", second: "second" });
    expect(others).toEqual([]);
  });

  it("follows an item of a list to the element in its position", () => {
    const text = "[first, second, third];";
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));
    const readDeclarations = sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source });

    const [earlier, ...others] = mapValueToEarlierValues({
      syntaxApi: SYNTAX_API,
      sources: createValueSources({ syntaxApi: SYNTAX_API, sourceFile: source, readDeclarations }),
      traced: { node: statement.expression, members: ["1", "read"] },
    });

    assert.isDefined(earlier);
    const written = earlier.node.getText();

    expect(written).toBe("second");
    expect(earlier.members).toEqual(["read"]);
    expect(others).toEqual([]);
  });

  it.each([
    { text: "store;\nconst { store } = context;", node: "{ store } = context", within: ["store"] },
    { text: "store;\nconst [, store] = pair;", node: "[, store] = pair", within: ["1"] },
    { text: "store;\nconst store = context;", node: "context", within: [] },
    { text: "store;\nlet store;\nstore = context;", node: "context", within: [] },
    { text: "store;\nlet store;\n({ held: store } = context);", node: "context", within: ["held"] },
  ])("follows the variable of $text to $node", ({ text, node, within }) => {
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));
    const readDeclarations = sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source });
    const [declaration] = readDeclarations(statement.expression);
    assert.isDefined(declaration);

    const [earlier, ...others] = mapValueToEarlierValues({
      syntaxApi: SYNTAX_API,
      sources: createValueSources({ syntaxApi: SYNTAX_API, sourceFile: source, readDeclarations }),
      traced: { node: declaration, members: ["read"] },
    });

    assert.isDefined(earlier);
    const written = earlier.node.getText();

    expect(written).toBe(node);
    expect(earlier.members).toEqual([...within, "read"]);
    expect(others).toEqual([]);
  });

  it("follows a member set on an object to the value it was given", () => {
    const text = "context;\nlet context;\ncontext.store = opened;";
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));
    const readDeclarations = sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source });
    const [declaration] = readDeclarations(statement.expression);
    assert.isDefined(declaration);

    const [earlier, ...others] = mapValueToEarlierValues({
      syntaxApi: SYNTAX_API,
      sources: createValueSources({ syntaxApi: SYNTAX_API, sourceFile: source, readDeclarations }),
      traced: { node: declaration, members: ["store", "read"] },
    });

    assert.isDefined(earlier);
    const written = earlier.node.getText();

    expect(written).toBe("opened");
    expect(earlier.members).toEqual(["read"]);
    expect(others).toEqual([]);
  });

  it("follows no member of an object to a value set on another", () => {
    const text = "context;\nlet context;\ncontext.store = opened;";
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));
    const readDeclarations = sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source });
    const [declaration] = readDeclarations(statement.expression);
    assert.isDefined(declaration);

    const earlier = mapValueToEarlierValues({
      syntaxApi: SYNTAX_API,
      sources: createValueSources({ syntaxApi: SYNTAX_API, sourceFile: source, readDeclarations }),
      traced: { node: declaration, members: ["clock", "read"] },
    });

    expect(earlier).toEqual([]);
  });
});
