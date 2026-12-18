import { assert, describe, expect, it } from "vitest";

import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import type { TestBodyForm } from "./test-body-logic.ts";
import { findValueBuiltTwiceForm } from "./value-built-twice.ts";

const VALUE_BUILT_TWICE: TestBodyForm = {
  introducedIn: "1",
  describes: "logic",
  remedy: {
    fix: "The test builds a value it already built, so a reader cannot tell whether the two are meant to be one value. Build it once, bind it to a name and pass that name.",
    form: "a-call-repeated-with-the-same-arguments",
  },
};

const BUILD_ROWS = [
  {
    name: "a string argument built again",
    statementsText:
      'const first = createRepoPath("src/a.ts");\nconst second = createRepoPath("src/a.ts");',
    position: 1,
    form: VALUE_BUILT_TWICE,
  },
  {
    name: "a constant argument built again",
    statementsText: "const first = present(PACKAGE_A);\nconst second = present(PACKAGE_A);",
    position: 1,
    form: VALUE_BUILT_TWICE,
  },
  {
    name: "an object of literals built again",
    statementsText:
      'const first = createVersion({ major: 1, tags: ["a"], stable: true });\nconst second = createVersion({ major: 1, tags: ["a"], stable: true });',
    position: 1,
    form: VALUE_BUILT_TWICE,
  },
  {
    name: "a template without substitutions built again",
    statementsText:
      "const first = createRepoPath(`src/a.ts`);\nconst second = createRepoPath(`src/a.ts`);",
    position: 1,
    form: VALUE_BUILT_TWICE,
  },
  {
    name: "a build first made inside another call",
    statementsText:
      'const first = pair(createRepoPath("src/a.ts"), other);\nconst second = createRepoPath("src/a.ts");',
    position: 1,
    form: VALUE_BUILT_TWICE,
  },
  {
    name: "the third build of one value",
    statementsText:
      "const first = createEdition(1);\nconst second = run(1);\nconst third = createEdition(1);",
    position: 2,
    form: VALUE_BUILT_TWICE,
  },
  {
    name: "the first build of a value",
    statementsText:
      'const first = createRepoPath("src/a.ts");\nconst second = createRepoPath("src/a.ts");',
    position: 0,
    form: undefined,
  },
  {
    name: "a build with another argument",
    statementsText:
      'const first = createRepoPath("src/a.ts");\nconst second = createRepoPath("src/b.ts");',
    position: 1,
    form: undefined,
  },
  {
    name: "a build from a name that isn't a constant",
    statementsText: "const first = createRepoPath(text);\nconst second = createRepoPath(text);",
    position: 1,
    form: undefined,
  },
  {
    name: "an object with a shorthand property",
    statementsText:
      "const first = createVersion({ major });\nconst second = createVersion({ major });",
    position: 1,
    form: undefined,
  },
  {
    name: "an array holding a name",
    statementsText: "const first = createRows([row]);\nconst second = createRows([row]);",
    position: 1,
    form: undefined,
  },
  {
    name: "a double set up to answer twice",
    statementsText:
      'const first = kindOf.mockReturnValueOnce("absent");\nconst second = kindOf.mockReturnValueOnce("absent");',
    position: 1,
    form: undefined,
  },
  {
    name: "a vi call repeated",
    statementsText:
      "const first = vi.advanceTimersByTime(100);\nconst second = vi.advanceTimersByTime(100);",
    position: 1,
    form: undefined,
  },
  {
    name: "an expect matcher repeated",
    statementsText:
      'const first = expect.stringContaining("a");\nconst second = expect.stringContaining("a");',
    position: 1,
    form: undefined,
  },
  {
    name: "an assert repeated",
    statementsText: "const first = assert.isOk(READY);\nconst second = assert.isOk(READY);",
    position: 1,
    form: undefined,
  },
  {
    name: "a call with no arguments repeated",
    statementsText: "const first = heldRead();\nconst second = heldRead();",
    position: 1,
    form: undefined,
  },
  {
    name: "a build first made inside a function the test passes on",
    statementsText:
      'const first = run(() => createRepoPath("src/a.ts"));\nconst second = createRepoPath("src/a.ts");',
    position: 1,
    form: undefined,
  },
  {
    name: "a written-out value that is not a call",
    statementsText: 'const first = "src/a.ts";\nconst second = "src/a.ts";',
    position: 1,
    form: undefined,
  },
  {
    name: "false built again",
    statementsText: "const first = createFlag(false);\nconst second = createFlag(false);",
    position: 1,
    form: VALUE_BUILT_TWICE,
  },
  {
    name: "an array mixing a literal and a name",
    statementsText: 'const first = createRows(["a", row]);\nconst second = createRows(["a", row]);',
    position: 1,
    form: undefined,
  },
  {
    name: "an object mixing a literal and a name",
    statementsText:
      "const first = createVersion({ major: 1, tag: name });\nconst second = createVersion({ major: 1, tag: name });",
    position: 1,
    form: undefined,
  },
  {
    name: "arguments mixing a literal and a name",
    statementsText:
      'const first = createRepoPath("src/a.ts", root);\nconst second = createRepoPath("src/a.ts", root);',
    position: 1,
    form: undefined,
  },
  {
    name: "a call discarded before the build",
    statementsText: 'cache.invalidate("cart");\nconst again = cache.invalidate("cart");',
    position: 1,
    form: undefined,
  },
  {
    name: "an awaited call discarded before the build",
    statementsText: 'await cache.invalidate("cart");\nconst again = cache.invalidate("cart");',
    position: 1,
    form: undefined,
  },
];

describe("findValueBuiltTwiceForm", () => {
  it.each(BUILD_ROWS)(
    "names $form.remedy.form for $name",
    async ({ statementsText, position, form }) => {
      const source = `it("builds", () => {\n${statementsText}\n});\n`;
      const loaded = await loadParsePort({
        peers: defaultTypeScriptPeers({
          installRoot: `${import.meta.dirname}/../../../../../..`,
          installForm: "source",
        }),
      });
      assert(loaded.outcome === "ok");
      const { syntaxApi } = loaded.value;
      const sourceFile = syntaxApi.createSourceFile(
        "builds.test.ts",
        source,
        syntaxApi.ScriptTarget.Latest,
        true,
      );
      const [registration] = sourceFile.statements;
      assert.isDefined(registration);
      assert(syntaxApi.isExpressionStatement(registration));
      assert(syntaxApi.isCallExpression(registration.expression));
      const [, callback] = registration.expression.arguments;
      assert.isDefined(callback);
      assert(syntaxApi.isArrowFunction(callback));
      assert(syntaxApi.isBlock(callback.body));
      const statement = callback.body.statements[position];
      assert.isDefined(statement);
      assert(syntaxApi.isVariableStatement(statement));
      const [declaration] = statement.declarationList.declarations;
      assert.isDefined(declaration);
      const { initializer } = declaration;
      assert.isDefined(initializer);

      const found = findValueBuiltTwiceForm({ syntaxApi, node: initializer });

      expect(found).toEqual(form);
    },
  );

  it("names no form for an awaited call the test repeats and discards", async () => {
    const source =
      'it("invalidates twice", async () => {\n  await cache.invalidate("cart");\n  await cache.invalidate("cart");\n});\n';
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const sourceFile = syntaxApi.createSourceFile(
      "builds.test.ts",
      source,
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [registration] = sourceFile.statements;
    assert.isDefined(registration);
    assert(syntaxApi.isExpressionStatement(registration));
    assert(syntaxApi.isCallExpression(registration.expression));
    const [, callback] = registration.expression.arguments;
    assert.isDefined(callback);
    assert(syntaxApi.isArrowFunction(callback));
    assert(syntaxApi.isBlock(callback.body));
    const [, repeated] = callback.body.statements;
    assert.isDefined(repeated);
    assert(syntaxApi.isExpressionStatement(repeated));
    assert(syntaxApi.isAwaitExpression(repeated.expression));

    const found = findValueBuiltTwiceForm({ syntaxApi, node: repeated.expression.expression });

    expect(found).toBeUndefined();
  });

  it("names no form for a build repeated inside a function the test passes on", async () => {
    const source =
      'it("builds", () => {\n  run(() => {\n    const first = createRepoPath("src/a.ts");\n    const second = createRepoPath("src/a.ts");\n  });\n});\n';
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const sourceFile = syntaxApi.createSourceFile(
      "builds.test.ts",
      source,
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [registration] = sourceFile.statements;
    assert.isDefined(registration);
    assert(syntaxApi.isExpressionStatement(registration));
    assert(syntaxApi.isCallExpression(registration.expression));
    const [, callback] = registration.expression.arguments;
    assert.isDefined(callback);
    assert(syntaxApi.isArrowFunction(callback));
    assert(syntaxApi.isBlock(callback.body));
    const [run] = callback.body.statements;
    assert.isDefined(run);
    assert(syntaxApi.isExpressionStatement(run));
    assert(syntaxApi.isCallExpression(run.expression));
    const [passedOn] = run.expression.arguments;
    assert.isDefined(passedOn);
    assert(syntaxApi.isArrowFunction(passedOn));
    assert(syntaxApi.isBlock(passedOn.body));
    const [, repeated] = passedOn.body.statements;
    assert.isDefined(repeated);
    assert(syntaxApi.isVariableStatement(repeated));
    const [declaration] = repeated.declarationList.declarations;
    assert.isDefined(declaration);
    const { initializer } = declaration;
    assert.isDefined(initializer);

    const found = findValueBuiltTwiceForm({ syntaxApi, node: initializer });

    expect(found).toBeUndefined();
  });

  it("names no form for a build repeated outside a test", async () => {
    const source =
      'const first = createRepoPath("src/a.ts");\nconst second = createRepoPath("src/a.ts");\n';
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const sourceFile = syntaxApi.createSourceFile(
      "builds.test.ts",
      source,
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [, repeated] = sourceFile.statements;
    assert.isDefined(repeated);
    assert(syntaxApi.isVariableStatement(repeated));
    const [declaration] = repeated.declarationList.declarations;
    assert.isDefined(declaration);
    const { initializer } = declaration;
    assert.isDefined(initializer);

    const found = findValueBuiltTwiceForm({ syntaxApi, node: initializer });

    expect(found).toBeUndefined();
  });
});
