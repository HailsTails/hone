import { assert, describe, expect, it } from "vitest";

import {
  defaultTypeScriptModules,
  type SyntaxNode,
  type SyntaxTree,
} from "../toolchain/typescript-parse.ts";
import {
  anyBearingOf,
  assertionOf,
  castShapeOf,
  castSnippetAt,
  mapAssertionToUnknownOperand,
  mapNodeToExpressionWithoutAssertion,
} from "./cast-shape.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

const located = ({
  source,
  nodeAt = (node) => node,
}: {
  readonly source: string;
  readonly nodeAt?: (node: SyntaxNode, tree: SyntaxTree) => SyntaxNode;
}) => {
  const tree: SyntaxTree = SYNTAX_API.createSourceFile(
    "src/casts.ts",
    source,
    SYNTAX_API.ScriptTarget.Latest,
    true,
  );
  const firstExpression = tree.getChildAt(0, tree).getChildAt(0, tree).getChildAt(0, tree);
  return { tree, node: nodeAt(firstExpression, tree) };
};

describe("assertions", () => {
  it.each([
    {
      name: "an as assertion",
      source: "candidate as Profile;\n",
      text: "candidate as Profile",
      form: "as",
    },
    {
      name: "an angle-bracket assertion",
      source: "<Profile>candidate;\n",
      text: "<Profile>candidate",
      form: "angle-bracket",
    },
  ] as const)("reads $name with its operand and type", ({ source, text, form }) => {
    const { tree, node } = located({ source });

    const assertion = assertionOf({ node, syntaxApi: SYNTAX_API });

    assert(assertion !== undefined);
    const read = {
      node: assertion.node.getText(tree),
      expression: assertion.expression.getText(tree),
      type: assertion.type.getText(tree),
      form: assertion.form,
    };

    expect(read).toEqual({ node: text, expression: "candidate", type: "Profile", form });
  });

  it("reads nothing from a node that is not an assertion", () => {
    const { node } = located({ source: "parse(candidate);\n" });

    const assertion = assertionOf({ node, syntaxApi: SYNTAX_API });

    expect(assertion).toBeUndefined();
  });
});

describe("mapNodeToExpressionWithoutAssertion", () => {
  it.each([
    { source: "(candidate) as Profile;", expression: "candidate" },
    { source: "<Profile>candidate;", expression: "candidate" },
    { source: "(candidate as unknown as Profile)!;", expression: "candidate" },
    { source: "read(candidate)!;", expression: "read(candidate)" },
  ])("reads the operand of $source", ({ source, expression }) => {
    const { tree, node } = located({ source });

    const operand = mapNodeToExpressionWithoutAssertion({ node, syntaxApi: SYNTAX_API });
    const read = operand.getText(tree);

    expect(read).toBe(expression);
  });
});

describe("any in an assertion's type", () => {
  it.each([
    { source: "raw as any;\n", bearing: "any-bearing" },
    { source: "<any>raw;\n", bearing: "any-bearing" },
    { source: "rows.value as Array<any>;\n", bearing: "any-bearing" },
    { source: "raw as Record<string, any>;\n", bearing: "any-bearing" },
    { source: "raw as Map<string, any>;\n", bearing: "any-bearing" },
    { source: "raw as { readonly field: ReadonlyArray<any> };\n", bearing: "any-bearing" },
    { source: "raw as (value: any) => void;\n", bearing: "any-bearing" },
    { source: "raw as unknown;\n", bearing: "any-free" },
    { source: "raw as AnyProfile;\n", bearing: "any-free" },
    { source: "raw as 'any';\n", bearing: "any-free" },
  ] as const)("reads $source as $bearing", ({ source, bearing }) => {
    const { node } = located({ source });
    const assertion = assertionOf({ node, syntaxApi: SYNTAX_API });
    assert(assertion !== undefined);

    const read = anyBearingOf({ typeNode: assertion.type, syntaxApi: SYNTAX_API });

    expect(read).toBe(bearing);
  });
});

describe("cast shapes", () => {
  it.each([
    {
      name: "an as const assertion",
      source: "['a'] as const;\n",
      text: "['a'] as const",
      shape: "const-assertion",
    },
    {
      name: "an angle-bracket const assertion",
      source: "<const>['a'];\n",
      text: "<const>['a']",
      shape: "const-assertion",
    },
    {
      name: "an unknown widening",
      source: "candidate as unknown;\n",
      text: "candidate as unknown",
      shape: "unknown-widening",
    },
    {
      name: "an angle-bracket unknown widening",
      source: "<unknown>candidate;\n",
      text: "<unknown>candidate",
      shape: "unknown-widening",
    },
    {
      name: "a cast to a named type",
      source: "candidate as Profile;\n",
      text: "candidate as Profile",
      shape: "type-assertion",
    },
    {
      name: "a cast over a parenthesised non-null assertion",
      source: "((x!) as T);\n",
      nodeAt: (node: SyntaxNode, tree: SyntaxTree) => node.getChildAt(1, tree),
      text: "(x!) as T",
      shape: "type-assertion",
    },
    {
      name: "an angle-bracket cast to a named type",
      source: "<Profile>candidate;\n",
      text: "<Profile>candidate",
      shape: "type-assertion",
    },
    {
      name: "a bare double cast",
      source: "candidate as unknown as Profile;\n",
      text: "candidate as unknown as Profile",
      shape: "through-unknown",
    },
    {
      name: "the inner half of a double cast",
      source: "candidate as unknown as Profile;\n",
      nodeAt: (node: SyntaxNode, tree: SyntaxTree) => node.getChildAt(0, tree),
      text: "candidate as unknown",
      shape: "unknown-widening",
    },
    {
      name: "a parenthesised double cast",
      source: "((candidate as unknown)) as Profile;\n",
      text: "((candidate as unknown)) as Profile",
      shape: "through-unknown",
    },
    {
      name: "a double cast passed as a call argument",
      source: "parse(candidate as unknown as Profile);\n",
      nodeAt: (node: SyntaxNode, tree: SyntaxTree) => node.getChildAt(2, tree).getChildAt(0, tree),
      text: "candidate as unknown as Profile",
      shape: "through-unknown",
    },
    {
      name: "a double cast over a property chain",
      source: "(response.body.payload as unknown as Profile).name;\n",
      nodeAt: (node: SyntaxNode, tree: SyntaxTree) => node.getChildAt(0, tree).getChildAt(1, tree),
      text: "response.body.payload as unknown as Profile",
      shape: "through-unknown",
    },
    {
      name: "an as cast over an angle-bracket widening",
      source: "<unknown>candidate as Profile;\n",
      text: "<unknown>candidate as Profile",
      shape: "through-unknown",
    },
    {
      name: "an angle-bracket cast over an angle-bracket widening",
      source: "<Profile><unknown>candidate;\n",
      text: "<Profile><unknown>candidate",
      shape: "through-unknown",
    },
    {
      name: "a double cast through a non-null assertion",
      source: "(candidate as unknown)! as Profile;\n",
      text: "(candidate as unknown)! as Profile",
      shape: "through-unknown",
    },
    {
      name: "a double cast through repeated non-null assertions",
      source: "((candidate as unknown)!)! as Profile;\n",
      text: "((candidate as unknown)!)! as Profile",
      shape: "through-unknown",
    },
    {
      name: "a double cast through a satisfies check",
      source: "(candidate as unknown satisfies unknown) as Profile;\n",
      text: "(candidate as unknown satisfies unknown) as Profile",
      shape: "through-unknown",
    },
    {
      name: "a const assertion through unknown",
      source: "<const>(<unknown>candidate);\n",
      text: "<const>(<unknown>candidate)",
      shape: "through-unknown",
    },
  ] as const)("reads $name as $shape", ({ source, nodeAt, text, shape }) => {
    const { tree, node } = located({ source, nodeAt });
    const assertion = assertionOf({ node, syntaxApi: SYNTAX_API });
    assert(assertion !== undefined);

    const read = {
      text: node.getText(tree),
      shape: castShapeOf({ assertion, syntaxApi: SYNTAX_API }),
    };

    expect(read).toEqual({ text, shape });
  });
});

describe("cast snippets", () => {
  it("reads eighty characters from the cast with line breaks as spaces, marking a cut", () => {
    const tree = SYNTAX_API.createSourceFile(
      "src/casts.ts",
      "x as Row;\nyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy\n",
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );

    const snippet = castSnippetAt({ sourceFile: tree, position: 0 });

    expect(snippet).toBe(
      "x as Row; yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy…",
    );
  });
});

describe("mapAssertionToUnknownOperand", () => {
  it.each([
    {
      name: "an as cast through unknown",
      source: "raw as unknown as User;\n",
      half: "raw as unknown",
    },
    {
      name: "a parenthesised angle-bracket half",
      source: "(<unknown>raw) as User;\n",
      half: "<unknown>raw",
    },
    {
      name: "a half wrapped in a non-null assertion",
      source: "(raw as unknown)! as User;\n",
      half: "raw as unknown",
    },
  ])("gives the unknown half of $name", ({ source, half }) => {
    const { tree, node } = located({ source });
    const assertion = assertionOf({ node, syntaxApi: SYNTAX_API });
    assert(assertion !== undefined);

    const operand = mapAssertionToUnknownOperand({ assertion, syntaxApi: SYNTAX_API });

    assert(operand !== undefined);
    const operandText = operand.node.getText(tree);

    expect(operandText).toBe(half);
  });

  it("gives nothing for a cast whose operand is not a widening to unknown", () => {
    const { node } = located({ source: "raw as User;\n" });
    const assertion = assertionOf({ node, syntaxApi: SYNTAX_API });
    assert(assertion !== undefined);

    const operand = mapAssertionToUnknownOperand({ assertion, syntaxApi: SYNTAX_API });

    expect(operand).toBeUndefined();
  });
});
