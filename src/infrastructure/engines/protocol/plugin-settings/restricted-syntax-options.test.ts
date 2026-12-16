import { describe, expect, it } from "vitest";

import { mapNameEndingsToRestrictions } from "./restricted-syntax-options.ts";

describe("mapNameEndingsToRestrictions", () => {
  it("restricts callable names ending in the word, sparing the listed names in either case", () => {
    const endings = [{ word: "Over", notEndingIn: ["CarriedOver", "Takeover"] }];

    const restrictions = mapNameEndingsToRestrictions({ kind: "name-endings", endings });

    expect(restrictions).toEqual([
      {
        selector:
          ':matches(FunctionDeclaration > Identifier.id, TSDeclareFunction > Identifier.id, :matches(MethodDefinition, TSAbstractMethodDefinition)[kind="method"] > Identifier.key, TSMethodSignature > Identifier.key, TSPropertySignature[typeAnnotation.typeAnnotation.type="TSFunctionType"] > Identifier.key, PropertyDefinition[value.type=/^(?:ArrowFunctionExpression|FunctionExpression)$/] > Identifier.key, VariableDeclarator:not([id.typeAnnotation]) > ObjectExpression.init > Property[value.type=/^(?:ArrowFunctionExpression|FunctionExpression)$/] > Identifier.key, VariableDeclarator[init.type=/^(?:ArrowFunctionExpression|FunctionExpression)$/] > Identifier.id, VariableDeclarator[init.type="CallExpression"][init.callee.property.name=/^(?:fn|mock[A-Za-z]*)$/]:has(:matches(CallExpression.init, MemberExpression > CallExpression.object)CallExpression[callee.object.name=/^(?:vi|jest)$/][callee.property.name="fn"]) > Identifier.id)[name=/[a-z0-9](?<![Cc]arried)Over$/]',
        message: "A callable name does not end in Over; name it with a plain verb.",
      },
    ]);
  });

  it("gives one restriction for each ending, in the vocabulary's order", () => {
    const endings = [
      { word: "Of", notEndingIn: [] },
      { word: "At", notEndingIn: [] },
    ];

    const restrictions = mapNameEndingsToRestrictions({ kind: "name-endings", endings });

    expect(restrictions).toEqual([
      {
        selector: expect.stringMatching(/\[name=\/\[a-z0-9\]Of\$\/\]$/u),
        message: "A callable name does not end in Of; name it with a plain verb.",
      },
      {
        selector: expect.stringMatching(/\[name=\/\[a-z0-9\]At\$\/\]$/u),
        message: "A callable name does not end in At; name it with a plain verb.",
      },
    ]);
  });

  it("restricts no name when it was handed no endings", () => {
    const restrictions = mapNameEndingsToRestrictions({ kind: "name-endings", endings: [] });

    expect(restrictions).toEqual([]);
  });
});
