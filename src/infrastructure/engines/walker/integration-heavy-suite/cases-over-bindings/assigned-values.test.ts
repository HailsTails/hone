import { assert, describe, expect, it } from "vitest";

import { defaultTypeScriptModules } from "../../runner/toolchain/typescript-parse.ts";
import { mapNodeToAssignedValues } from "./assigned-values.ts";
import { mapNodeToInnerExpression } from "./inner-expression.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

describe("mapNodeToAssignedValues", () => {
  it.each([
    { text: "store = open();", name: "store", members: [], within: [] },
    { text: "store ??= open();", name: "store", members: [], within: [] },
    { text: "store ||= open();", name: "store", members: [], within: [] },
    {
      text: "context.disk.store = open();",
      name: "context",
      members: ["disk", "store"],
      within: [],
    },
    {
      text: "(context as Context).store = open();",
      name: "context",
      members: ["store"],
      within: [],
    },
    { text: "({ store } = open());", name: "store", members: [], within: ["store"] },
    { text: "({ store: held } = open());", name: "held", members: [], within: ["store"] },
    { text: "[, store] = open();", name: "store", members: [], within: ["1"] },
    {
      text: "({ stores: [context.store] } = open());",
      name: "context",
      members: ["store"],
      within: ["stores", "0"],
    },
  ])("reads the name, member and value of $text", ({ text, name, members, within }) => {
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));
    const node = mapNodeToInnerExpression({ syntaxApi: SYNTAX_API, node: statement.expression });

    const [assigned] = mapNodeToAssignedValues({ syntaxApi: SYNTAX_API, node });

    assert.isDefined(assigned);
    const written = { name: assigned.name.getText(), assigned: assigned.assigned.getText() };

    expect(written).toEqual({ name, assigned: "open()" });
    expect(assigned.members).toEqual(members);
    expect(assigned.within).toEqual(within);
  });

  it.each([{ text: "store === open();" }, { text: "open().store = 1;" }, { text: "open();" }])(
    "reads nothing from $text",
    ({ text }) => {
      const source = SYNTAX_API.createSourceFile(
        "input.ts",
        text,
        SYNTAX_API.ScriptTarget.Latest,
        true,
      );
      const [statement] = source.statements;
      assert.isDefined(statement);
      assert(SYNTAX_API.isExpressionStatement(statement));

      const assigned = mapNodeToAssignedValues({
        syntaxApi: SYNTAX_API,
        node: statement.expression,
      });

      expect(assigned).toEqual([]);
    },
  );
});
