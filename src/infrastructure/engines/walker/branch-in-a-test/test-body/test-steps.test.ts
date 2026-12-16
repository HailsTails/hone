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
    statementsText: "const lines = [2];\n\nconst sum = total(lines);\nexpect(sum).toBe(2);",
    position: 2,
    form: ASSERTION_STRAIGHT_AFTER_A_STEP,
  },
  {
    name: "an act straight above an assert that runs into the first expect",
    statementsText: "const sum = total([2]);\nassert(sum > 0);\nexpect(sum).toBe(2);",
    position: 1,
    form: ASSERTION_STRAIGHT_AFTER_A_STEP,
  },
  {
    name: "an act a blank line above an assert that runs into the first expect",
    statementsText: "const sum = total([2]);\n\nassert(sum > 0);\nexpect(sum).toBe(2);",
    position: 1,
    form: undefined,
  },
  {
    name: "an assert a blank line above the first expect",
    statementsText: "const sum = total([2]);\nassert(sum > 0);\n\nexpect(sum).toBe(2);",
    position: 2,
    form: undefined,
  },
  {
    name: "an awaited expect straight after the act",
    statementsText: "const saved = save([2]);\nawait expect(saved).resolves.toBe(2);",
    position: 1,
    form: ASSERTION_STRAIGHT_AFTER_A_STEP,
  },
  {
    name: "a read of the act's result that runs into the first expect",
    statementsText:
      "const sums = total([2]);\n\nconst [sum] = sums;\nassert.isDefined(sum);\nexpect(sum).toBe(2);",
    position: 1,
    form: undefined,
  },
  {
    name: "an act straight above a read that runs into the first expect",
    statementsText: "const sums = total([2]);\nconst [sum] = sums;\nexpect(sum).toBe(2);",
    position: 1,
    form: ASSERTION_STRAIGHT_AFTER_A_STEP,
  },
  {
    name: "a read after the first expect",
    statementsText:
      "const sums = total([2]);\n\nexpect(sums).toHaveLength(1);\nconst [sum] = sums;\nexpect(sum).toBe(2);",
    position: 2,
    form: undefined,
  },
  {
    name: "a first expect with nothing before it",
    statementsText: "expect(LINES).toEqual([2]);",
    position: 0,
    form: undefined,
  },
  {
    name: "arrange read by the act in one paragraph",
    statementsText: "const lines = [2];\nconst sum = total(lines);\n\nexpect(sum).toBe(2);",
    position: 0,
    form: ARRANGE_AND_ACT_IN_ONE_PARAGRAPH,
  },
  {
    name: "a destructured name read by the act in one paragraph",
    statementsText: "const [line] = LINES;\nconst sum = total([line]);\n\nexpect(sum).toBe(2);",
    position: 0,
    form: ARRANGE_AND_ACT_IN_ONE_PARAGRAPH,
  },
  {
    name: "the act's own line in one paragraph",
    statementsText: "const lines = [2];\nconst sum = total(lines);\n\nexpect(sum).toBe(2);",
    position: 1,
    form: undefined,
  },
  {
    name: "two acts that read nothing of each other",
    statementsText:
      "const first = total([2]);\nconst second = total([3]);\n\nexpect([first, second]).toEqual([2, 3]);",
    position: 0,
    form: undefined,
  },
  {
    name: "arrange a blank line above the act",
    statementsText: "const lines = [2];\n\nconst sum = total(lines);\n\nexpect(sum).toBe(2);",
    position: 0,
    form: undefined,
  },
  {
    name: "expect.assertions read as a step before the act",
    statementsText: "expect.assertions(1);\nconst sum = total([2]);\n\nexpect(sum).toBe(2);",
    position: 1,
    form: undefined,
  },
  {
    name: "a later act after the first expect",
    statementsText:
      "const sum = total([2]);\n\nexpect(sum).toBe(2);\nconst again = total([3]);\nexpect(again).toBe(3);",
    position: 2,
    form: STEP_AFTER_THE_FIRST_ASSERTION,
  },
  {
    name: "a second later step after the first one",
    statementsText:
      "const sum = total([2]);\n\nexpect(sum).toBe(2);\nconst again = total([3]);\nconst more = total([4]);\nexpect([again, more]).toEqual([3, 4]);",
    position: 3,
    form: undefined,
  },
  {
    name: "an assert after the first expect",
    statementsText: "const sum = total([2]);\n\nexpect(sum).toBe(2);\nassert.isAbove(sum, 0);",
    position: 2,
    form: undefined,
  },
];

describe("findTestStepForm", () => {
  it.each(STEP_ROWS)(
    "names $form.remedy.form for $name",
    async ({ statementsText, position, form }) => {
      const source = `it("totals", () => {\n${statementsText}\n});\n`;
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
      assert(registration !== undefined);
      assert(syntaxApi.isExpressionStatement(registration));
      const call = registration.expression;
      assert(syntaxApi.isCallExpression(call));
      const [, callback] = call.arguments;
      assert(callback !== undefined);
      assert(syntaxApi.isArrowFunction(callback));
      assert(syntaxApi.isBlock(callback.body));
      const statement = callback.body.statements[position];
      assert(statement !== undefined);

      const found = findTestStepForm({ syntaxApi, node: statement });

      expect(found).toEqual(form);
    },
  );

  it("names no form for a statement inside a hook", async () => {
    const source = "beforeEach(() => {\n  const sum = total([2]);\n  expect(sum).toBe(2);\n});\n";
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
    assert(registration !== undefined);
    assert(syntaxApi.isExpressionStatement(registration));
    const call = registration.expression;
    assert(syntaxApi.isCallExpression(call));
    const [callback] = call.arguments;
    assert(callback !== undefined);
    assert(syntaxApi.isArrowFunction(callback));
    assert(syntaxApi.isBlock(callback.body));
    const [, statement] = callback.body.statements;
    assert(statement !== undefined);

    const found = findTestStepForm({ syntaxApi, node: statement });

    expect(found).toBeUndefined();
  });

  it("names the form for a test registered through it.each", async () => {
    const source =
      'it.each(ROWS)("totals $name", ({ lines }) => {\n  const sum = total(lines);\n  expect(sum).toBe(2);\n});\n';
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
    assert(registration !== undefined);
    assert(syntaxApi.isExpressionStatement(registration));
    const call = registration.expression;
    assert(syntaxApi.isCallExpression(call));
    const [, callback] = call.arguments;
    assert(callback !== undefined);
    assert(syntaxApi.isArrowFunction(callback));
    assert(syntaxApi.isBlock(callback.body));
    const [, statement] = callback.body.statements;
    assert(statement !== undefined);

    const found = findTestStepForm({ syntaxApi, node: statement });

    expect(found).toEqual(ASSERTION_STRAIGHT_AFTER_A_STEP);
  });
});
