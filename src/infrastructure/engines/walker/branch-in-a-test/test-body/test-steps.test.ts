import { assert, describe, expect, it } from "vitest";

import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import type { TestBodyForm } from "./test-body-logic.ts";
import { findTestStepForm } from "./test-steps.ts";

const ASSERTION_STRAIGHT_AFTER_A_STEP: TestBodyForm = {
  introducedIn: "1",
  describes: "an-assertion-shape",
  remedy: {
    fix: "The assertion runs straight on from the act, so the reader cannot see where acting stops. Put a blank line before the first assertion.",
    form: "an-assertion-straight-after-a-step",
  },
};

const ARRANGE_AND_ACT_IN_ONE_PARAGRAPH: TestBodyForm = {
  introducedIn: "1",
  describes: "an-assertion-shape",
  remedy: {
    fix: "Arrange and act read as one step. Put a blank line between the input the test writes out and the act that uses it.",
    form: "arrange-and-act-in-one-paragraph",
  },
};

const STEP_AFTER_THE_FIRST_ASSERTION: TestBodyForm = {
  introducedIn: "1",
  describes: "an-assertion-shape",
  remedy: {
    fix: "A step after an assertion makes the test prove things in turn. Bind every result before the first assertion, or give the later act its own test.",
    form: "a-step-after-the-first-assertion",
  },
};

const STEP_ROWS = [
  {
    name: "an act straight above the first expect",
    source:
      'it("totals", () => {\nconst lines = [2];\n\nconst sum = total(lines);\nexpect(sum).toBe(2);\n});\n',
    argument: 1,
    position: 2,
    form: ASSERTION_STRAIGHT_AFTER_A_STEP,
  },
  {
    name: "an act straight above an assert that runs into the first expect",
    source:
      'it("totals", () => {\nconst sum = total([2]);\nassert(sum > 0);\nexpect(sum).toBe(2);\n});\n',
    argument: 1,
    position: 1,
    form: ASSERTION_STRAIGHT_AFTER_A_STEP,
  },
  {
    name: "an act a blank line above an assert that runs into the first expect",
    source:
      'it("totals", () => {\nconst sum = total([2]);\n\nassert(sum > 0);\nexpect(sum).toBe(2);\n});\n',
    argument: 1,
    position: 1,
    form: undefined,
  },
  {
    name: "an assert a blank line above the first expect",
    source:
      'it("totals", () => {\nconst sum = total([2]);\nassert(sum > 0);\n\nexpect(sum).toBe(2);\n});\n',
    argument: 1,
    position: 2,
    form: undefined,
  },
  {
    name: "an awaited expect straight after the act",
    source:
      'it("totals", () => {\nconst saved = save([2]);\nawait expect(saved).resolves.toBe(2);\n});\n',
    argument: 1,
    position: 1,
    form: ASSERTION_STRAIGHT_AFTER_A_STEP,
  },
  {
    name: "a read of the act's result that runs into the first expect",
    source:
      'it("totals", () => {\nconst sums = total([2]);\n\nconst [sum] = sums;\nassert.isDefined(sum);\nexpect(sum).toBe(2);\n});\n',
    argument: 1,
    position: 1,
    form: undefined,
  },
  {
    name: "an act straight above a read that runs into the first expect",
    source:
      'it("totals", () => {\nconst sums = total([2]);\nconst [sum] = sums;\nexpect(sum).toBe(2);\n});\n',
    argument: 1,
    position: 1,
    form: ASSERTION_STRAIGHT_AFTER_A_STEP,
  },
  {
    name: "a read after the first expect",
    source:
      'it("totals", () => {\nconst sums = total([2]);\n\nexpect(sums).toHaveLength(1);\nconst [sum] = sums;\nexpect(sum).toBe(2);\n});\n',
    argument: 1,
    position: 2,
    form: undefined,
  },
  {
    name: "a first expect with nothing before it",
    source: 'it("totals", () => {\nexpect(LINES).toEqual([2]);\n});\n',
    argument: 1,
    position: 0,
    form: undefined,
  },
  {
    name: "arrange read by the act in one paragraph",
    source:
      'it("totals", () => {\nconst lines = [2];\nconst sum = total(lines);\n\nexpect(sum).toBe(2);\n});\n',
    argument: 1,
    position: 0,
    form: ARRANGE_AND_ACT_IN_ONE_PARAGRAPH,
  },
  {
    name: "a destructured name read by the act in one paragraph",
    source:
      'it("totals", () => {\nconst [line] = LINES;\nconst sum = total([line]);\n\nexpect(sum).toBe(2);\n});\n',
    argument: 1,
    position: 0,
    form: ARRANGE_AND_ACT_IN_ONE_PARAGRAPH,
  },
  {
    name: "an object-destructured name read by the act in one paragraph",
    source:
      'it("totals", () => {\nconst { line } = ROW;\nconst sum = total([line]);\n\nexpect(sum).toBe(2);\n});\n',
    argument: 1,
    position: 0,
    form: ARRANGE_AND_ACT_IN_ONE_PARAGRAPH,
  },
  {
    name: "the act's own line in one paragraph",
    source:
      'it("totals", () => {\nconst lines = [2];\nconst sum = total(lines);\n\nexpect(sum).toBe(2);\n});\n',
    argument: 1,
    position: 1,
    form: undefined,
  },
  {
    name: "two acts that read nothing of each other",
    source:
      'it("totals", () => {\nconst first = total([2]);\nconst second = total([3]);\n\nexpect([first, second]).toEqual([2, 3]);\n});\n',
    argument: 1,
    position: 0,
    form: undefined,
  },
  {
    name: "arrange a blank line above the act",
    source:
      'it("totals", () => {\nconst lines = [2];\n\nconst sum = total(lines);\n\nexpect(sum).toBe(2);\n});\n',
    argument: 1,
    position: 0,
    form: undefined,
  },
  {
    name: "expect.assertions read as a step before the act",
    source:
      'it("totals", () => {\nexpect.assertions(1);\nconst sum = total([2]);\n\nexpect(sum).toBe(2);\n});\n',
    argument: 1,
    position: 1,
    form: undefined,
  },
  {
    name: "a later act after the first expect",
    source:
      'it("totals", () => {\nconst sum = total([2]);\n\nexpect(sum).toBe(2);\nconst again = total([3]);\nexpect(again).toBe(3);\n});\n',
    argument: 1,
    position: 2,
    form: STEP_AFTER_THE_FIRST_ASSERTION,
  },
  {
    name: "a second later step after the first one",
    source:
      'it("totals", () => {\nconst sum = total([2]);\n\nexpect(sum).toBe(2);\nconst again = total([3]);\nconst more = total([4]);\nexpect([again, more]).toEqual([3, 4]);\n});\n',
    argument: 1,
    position: 3,
    form: undefined,
  },
  {
    name: "an assert after the first expect",
    source:
      'it("totals", () => {\nconst sum = total([2]);\n\nexpect(sum).toBe(2);\nassert.isAbove(sum, 0);\n});\n',
    argument: 1,
    position: 2,
    form: undefined,
  },
  {
    name: "a test registered with test",
    source: 'test("totals", () => {\nconst sum = total([2]);\nexpect(sum).toBe(2);\n});\n',
    argument: 1,
    position: 1,
    form: ASSERTION_STRAIGHT_AFTER_A_STEP,
  },
  {
    name: "a test registered through it.each",
    source:
      'it.each(ROWS)("totals $name", ({ lines }) => {\nconst sum = total(lines);\nexpect(sum).toBe(2);\n});\n',
    argument: 1,
    position: 1,
    form: ASSERTION_STRAIGHT_AFTER_A_STEP,
  },
  {
    name: "a statement inside a hook",
    source: "beforeEach(() => {\nconst sum = total([2]);\nexpect(sum).toBe(2);\n});\n",
    argument: 0,
    position: 1,
    form: undefined,
  },
  {
    name: "a function after the first expect",
    source:
      'it("totals", () => {\nconst sum = total([2]);\n\nexpect(sum).toBe(2);\nconst again = () => total([3]);\n});\n',
    argument: 1,
    position: 2,
    form: undefined,
  },
  {
    name: "a new value built after the first expect",
    source:
      'it("totals", () => {\nconst sum = total([2]);\n\nexpect(sum).toBe(2);\nconst seen = new Set([sum]);\n});\n',
    argument: 1,
    position: 2,
    form: STEP_AFTER_THE_FIRST_ASSERTION,
  },
  {
    name: "an await after the first expect",
    source:
      'it("totals", () => {\nconst sum = total([2]);\n\nexpect(sum).toBe(2);\nconst saved = await pending;\n});\n',
    argument: 1,
    position: 2,
    form: STEP_AFTER_THE_FIRST_ASSERTION,
  },
  {
    name: "a tagged template after the first expect",
    source:
      'it("totals", () => {\nconst sum = total([2]);\n\nexpect(sum).toBe(2);\nconst query = sql`a`;\n});\n',
    argument: 1,
    position: 2,
    form: STEP_AFTER_THE_FIRST_ASSERTION,
  },
  {
    name: "expect.hasAssertions read as a step",
    source:
      'it("totals", () => {\nexpect.hasAssertions();\n\nconst sum = total([2]);\n\nexpect(sum).toBe(2);\n});\n',
    argument: 1,
    position: 1,
    form: undefined,
  },
  {
    name: "an expect in parentheses straight after the act",
    source: 'it("totals", () => {\nconst sum = total([2]);\n(expect(sum)).toBe(2);\n});\n',
    argument: 1,
    position: 1,
    form: ASSERTION_STRAIGHT_AFTER_A_STEP,
  },
  {
    name: "an expect read through an index straight after the act",
    source: 'it("totals", () => {\nconst sum = total([2]);\nexpect(sum)["toBe"](2);\n});\n',
    argument: 1,
    position: 1,
    form: ASSERTION_STRAIGHT_AFTER_A_STEP,
  },
  {
    name: "an object key named like an arranged value",
    source:
      'it("totals", () => {\nconst record = makeRecord();\nconst response = send({ record: KNOWN });\n\nexpect([record, response]).toEqual([KNOWN, KNOWN]);\n});\n',
    argument: 1,
    position: 0,
    form: undefined,
  },
  {
    name: "an arranged value whose member the act calls",
    source:
      'it("saves", () => {\nconst client = makeClient();\nconst saved = client.save(KNOWN);\n\nexpect(saved).toBe(KNOWN);\n});\n',
    argument: 1,
    position: 0,
    form: ARRANGE_AND_ACT_IN_ONE_PARAGRAPH,
  },
  {
    name: "an arranged value passed as an object key's value",
    source:
      'it("totals", () => {\nconst lines = [2];\nconst sum = total({ input: lines });\n\nexpect(sum).toBe(2);\n});\n',
    argument: 1,
    position: 0,
    form: ARRANGE_AND_ACT_IN_ONE_PARAGRAPH,
  },
  {
    name: "a member named like an arranged value",
    source:
      'it("totals", () => {\nconst record = makeRecord();\nconst response = client.record(KNOWN);\n\nexpect([record, response]).toEqual([KNOWN, KNOWN]);\n});\n',
    argument: 1,
    position: 0,
    form: undefined,
  },
  {
    name: "a shorthand key that reads an arranged value",
    source:
      'it("totals", () => {\nconst record = makeRecord();\nconst response = send({ record });\n\nexpect(response).toEqual(KNOWN);\n});\n',
    argument: 1,
    position: 0,
    form: ARRANGE_AND_ACT_IN_ONE_PARAGRAPH,
  },
  {
    name: "an act started, run on and awaited",
    source:
      'it("totals", () => {\nconst pending = save();\nawait vi.runAllTimersAsync();\nconst saved = await pending;\n\nexpect(saved).toBe(KNOWN);\n});\n',
    argument: 1,
    position: 0,
    form: undefined,
  },
  {
    name: "a fixture read with no act",
    source:
      'it("totals", () => {\nconst rows = FIXTURE;\nconst [first] = rows;\n\nexpect(first).toBe(KNOWN);\n});\n',
    argument: 1,
    position: 0,
    form: undefined,
  },
  {
    name: "a binding key named like an arranged value",
    source:
      'it("totals", () => {\nconst lines = [2];\nconst { lines: total } = read(KNOWN);\n\nexpect(total).toBe(KNOWN);\n});\n',
    argument: 1,
    position: 0,
    form: undefined,
  },
  {
    name: "a type named like an arranged value",
    source:
      'it("totals", () => {\nconst Lines = [2];\nconst sum = total<Lines>([2]);\n\nexpect(sum).toBe(2);\n});\n',
    argument: 1,
    position: 0,
    form: undefined,
  },
];

describe("findTestStepForm", () => {
  it.each(STEP_ROWS)(
    "names $form.remedy.form for $name",
    async ({ source, argument, position, form }) => {
      const loaded = await loadParsePort({
        peers: defaultTypeScriptPeers({
          installRoot: `${import.meta.dirname}/../../../../../..`,
          installForm: "source",
        }),
      });
      assert(loaded.outcome === "ok");
      const { syntaxApi } = loaded.value;
      const sourceFile = syntaxApi.createSourceFile(
        "steps.test.ts",
        source,
        syntaxApi.ScriptTarget.Latest,
        true,
      );
      const [registration] = sourceFile.statements;
      assert.isDefined(registration);
      assert(syntaxApi.isExpressionStatement(registration));
      assert(syntaxApi.isCallExpression(registration.expression));
      const callback = registration.expression.arguments[argument];
      assert.isDefined(callback);
      assert(syntaxApi.isArrowFunction(callback));
      assert(syntaxApi.isBlock(callback.body));
      const statement = callback.body.statements[position];

      assert.isDefined(statement);
      const found = findTestStepForm({ syntaxApi, node: statement });

      expect(found).toEqual(form);
    },
  );

  it("names the form for a test whose callback is a function expression", async () => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const sourceFile = syntaxApi.createSourceFile(
      "steps.test.ts",
      'it("totals", function () {\n  const sum = total([2]);\n  expect(sum).toBe(2);\n});\n',
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [registration] = sourceFile.statements;
    assert.isDefined(registration);
    assert(syntaxApi.isExpressionStatement(registration));
    assert(syntaxApi.isCallExpression(registration.expression));
    const [, callback] = registration.expression.arguments;
    assert.isDefined(callback);
    assert(syntaxApi.isFunctionExpression(callback));
    const [, statement] = callback.body.statements;

    assert.isDefined(statement);
    const found = findTestStepForm({ syntaxApi, node: statement });

    expect(found).toEqual(ASSERTION_STRAIGHT_AFTER_A_STEP);
  });
});
