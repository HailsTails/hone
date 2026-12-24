import { assert, describe, expect, it } from "vitest";

import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { findPartialMatchForm } from "./partial-match.ts";
import type { TestBodyForm } from "./test-body-logic.ts";

const PARTIAL_OBJECT_MATCH: TestBodyForm = {
  introducedIn: "1",
  describes: "an-assertion-shape",
  remedy: {
    fix: "A partial match passes when the unit gives back more than it should. Assert the whole value with toEqual, binding what only the run knows. For a negated match, assert the whole expected value when it is known, or the forbidden property directly.",
    form: "a-partial-object-match",
  },
};

const TYPE_ONLY_MATCH: TestBodyForm = {
  introducedIn: "5",
  describes: "an-assertion-shape",
  remedy: {
    fix: "A type match passes whatever value of that type the unit gives back. Write the value out, taking what only the run knows from the fake that supplies it. For a function, assert the very function the unit should pass on, or call it and assert what it does.",
    form: "a-type-only-match",
  },
};

const MATCH_ROWS = [
  {
    name: "toMatchObject on an expect",
    source: "expect(order).toMatchObject({ total: 5 });",
    form: PARTIAL_OBJECT_MATCH,
  },
  {
    name: "toMatchObject after not",
    source: "expect(order).not.toMatchObject({ total: 4 });",
    form: PARTIAL_OBJECT_MATCH,
  },
  {
    name: "toMatchObject after resolves",
    source: "expect(saving).resolves.toMatchObject({ id: 1 });",
    form: PARTIAL_OBJECT_MATCH,
  },
  {
    name: "expect.objectContaining",
    source: "expect.objectContaining({ id: 1 });",
    form: PARTIAL_OBJECT_MATCH,
  },
  {
    name: "expect.not.objectContaining",
    source: "expect.not.objectContaining({ id: 1 });",
    form: PARTIAL_OBJECT_MATCH,
  },
  {
    name: "expect.any with Function",
    source: "expect.any(Function);",
    form: TYPE_ONLY_MATCH,
  },
  {
    name: "expect.any with a class of the test's own",
    source: "expect.any(OrderSaved);",
    form: TYPE_ONLY_MATCH,
  },
  { name: "toEqual on an expect", source: "expect(order).toEqual({ total: 5 });", form: undefined },
  { name: "expect.arrayContaining", source: "expect.arrayContaining([1]);", form: undefined },
  {
    name: "toMatchObject on a value that isn't an expect",
    source: "order.toMatchObject({ total: 5 });",
    form: undefined,
  },
  {
    name: "toMatchObject on a string literal named expect",
    source: '"expect".toMatchObject({ total: 5 });',
    form: undefined,
  },
  { name: "any on a value that isn't an expect", source: "orders.any(String);", form: undefined },
  { name: "a bare any call", source: "any(String);", form: undefined },
  { name: "a bare toMatchObject call", source: "toMatchObject({ total: 5 });", form: undefined },
  {
    name: "a member read off objectContaining",
    source: "expect.objectContaining.length;",
    form: undefined,
  },
];

describe("findPartialMatchForm", () => {
  it.each(MATCH_ROWS)("names $form.remedy.form for $name", async ({ source, form }) => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const sourceFile = syntaxApi.createSourceFile(
      "partial.test.ts",
      source,
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [statement] = sourceFile.statements;
    assert.isDefined(statement);
    assert(syntaxApi.isExpressionStatement(statement));

    const found = findPartialMatchForm({ syntaxApi, node: statement.expression });

    expect(found).toEqual(form);
  });
});
