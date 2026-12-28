import { assert, describe, expect, it } from "vitest";

import { sourceValueLookupOf } from "../../runner/pieces/source-bindings.ts";
import { defaultTypeScriptModules } from "../../runner/toolchain/typescript-parse.ts";
import { mapNodeToCaseCount } from "./test-cases.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

describe("mapNodeToCaseCount", () => {
  it.each([
    { text: 'it("reads", work);', cases: 1 },
    { text: 'it.skip("reads", work);', cases: 1 },
    { text: 'it.todo("reads");', cases: 0 },
    { text: 'it("reads", { timeout: 10 }, work);', cases: 1 },
    { text: 'it("reads", { timeout: 10 });', cases: 0 },
    { text: 'it("reads", () => 1, 10);', cases: 1 },
    { text: 'it("reads", 10);', cases: 0 },
    { text: 'test.skip(onWindows, "no symlinks");', cases: 0 },
    { text: "test.skip(onWindows, `no ${links}`);", cases: 0 },
    { text: 'test.skip(onWindows, REASON);\nconst REASON = "no symlinks";', cases: 0 },
    { text: 'it("reads", work);\nconst work = () => 1;', cases: 1 },
    { text: 'test.skip(!process.env.X, "no " + process.env.X);', cases: 0 },
    { text: 'test.skip(onWindows, REASON);\nimport { REASON } from "./reasons.ts";', cases: 0 },
    { text: "test.skip(onWindows, REASONS.win);", cases: 0 },
    { text: 'test.skip(onWindows, reasonFor("x"));', cases: 0 },
    { text: 'test.skip(({ browser }) => browser === "x", "no symlinks");', cases: 0 },
    { text: 'test.skip("reads" + name, work);', cases: 1 },
    { text: "test.skip(first + second, work);", cases: 0 },
    { text: 'test.skip(name === "x", work);', cases: 0 },
    { text: "it.only(TITLE, work);", cases: 1 },
    { text: 'test.skip(TITLE, () => 1);\nimport { TITLE } from "./titles.ts";', cases: 1 },
    { text: 'test.skip(TITLE, work);\nconst TITLE = "reads";', cases: 1 },
    { text: 'it.skip(`reads ${name}`, work);\nimport { work } from "./work.ts";', cases: 1 },
    { text: "test.skipIf(onWindows)(TITLE, work);", cases: 1 },
    { text: 'it(TITLE, work);\nimport { TITLE, work } from "./titles.ts";', cases: 1 },
    { text: 'it("reads", work);\nfunction work() {}', cases: 1 },
    { text: 'it("reads", work);\nconst work = work;', cases: 1 },
    { text: 'describe.each([1, 2])("reader", work);', cases: 0 },
    { text: 'store.write("one", work);', cases: 0 },
    { text: 'it.each([1, 2, 3])("reads", work);', cases: 3 },
    { text: 'it.for([1, 2])("reads", work);', cases: 2 },
    { text: 'it.each([])("reads", work);', cases: 0 },
    { text: 'it.each([1, 2], "reads");', cases: 0 },
    { text: 'it.each([...ROWS, 3])("reads", work);\nconst ROWS = [1, 2] as const;', cases: 3 },
    { text: 'it.each(ROWS)("reads", work);\nconst ROWS = [...ROWS];', cases: 1 },
    { text: 'it.each(ROWS)("reads", work);\nimport { ROWS } from "./rows.ts";', cases: 1 },
    { text: 'it.each(createRows())("reads", work);', cases: 1 },
    { text: 'it.each()("reads", work);', cases: 1 },
    { text: 'it.each`a | b`("reads", work);', cases: 0 },
    { text: 'it.each(ROWS)("reads", work);\nconst ROWS = [];\nROWS.push(1);', cases: 1 },
    { text: 'it.each`a | b\n${1} | ${2}\n${3} | ${4}`("reads", work);', cases: 2 },
  ])("counts $cases in $text", ({ text, cases }) => {
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));

    const counted = mapNodeToCaseCount({
      syntaxApi: SYNTAX_API,
      node: statement.expression,
      readDeclarations: sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source }),
    });

    expect(counted).toBe(cases);
  });
});
