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
    statementsText: 'createRepoPath("src/a.ts");\ncreateRepoPath("src/a.ts");',
    position: 1,
    form: VALUE_BUILT_TWICE,
  },
  {
    name: "a constant argument built again",
    statementsText: "present(PACKAGE_A);\npresent(PACKAGE_A);",
    position: 1,
    form: VALUE_BUILT_TWICE,
  },
  {
    name: "an object of literals built again",
    statementsText:
      'createVersion({ major: 1, tags: ["a"], stable: true });\ncreateVersion({ major: 1, tags: ["a"], stable: true });',
    position: 1,
    form: VALUE_BUILT_TWICE,
  },
  {
    name: "a template without substitutions built again",
    statementsText: "createRepoPath(`src/a.ts`);\ncreateRepoPath(`src/a.ts`);",
    position: 1,
    form: VALUE_BUILT_TWICE,
  },
  {
    name: "a build first made inside another call",
    statementsText: 'pair(createRepoPath("src/a.ts"), other);\ncreateRepoPath("src/a.ts");',
    position: 1,
    form: VALUE_BUILT_TWICE,
  },
  {
    name: "the third build of one value",
    statementsText: "createEdition(1);\nrun(1);\ncreateEdition(1);",
    position: 2,
    form: VALUE_BUILT_TWICE,
  },
  {
    name: "the first build of a value",
    statementsText: 'createRepoPath("src/a.ts");\ncreateRepoPath("src/a.ts");',
    position: 0,
    form: undefined,
  },
  {
    name: "a build with another argument",
    statementsText: 'createRepoPath("src/a.ts");\ncreateRepoPath("src/b.ts");',
    position: 1,
    form: undefined,
  },
  {
    name: "a build from a name that isn't a constant",
    statementsText: "createRepoPath(text);\ncreateRepoPath(text);",
    position: 1,
    form: undefined,
  },
  {
    name: "an object with a shorthand property",
    statementsText: "createVersion({ major });\ncreateVersion({ major });",
    position: 1,
    form: undefined,
  },
  {
    name: "an array holding a name",
    statementsText: "createRows([row]);\ncreateRows([row]);",
    position: 1,
    form: undefined,
  },
  {
    name: "a double set up to answer twice",
    statementsText: 'kindOf.mockReturnValueOnce("absent");\nkindOf.mockReturnValueOnce("absent");',
    position: 1,
    form: undefined,
  },
  {
    name: "a vi call repeated",
    statementsText: "vi.advanceTimersByTime(100);\nvi.advanceTimersByTime(100);",
    position: 1,
    form: undefined,
  },
  {
    name: "an expect matcher repeated",
    statementsText: 'expect.stringContaining("a");\nexpect.stringContaining("a");',
    position: 1,
    form: undefined,
  },
  {
    name: "an assert repeated",
    statementsText: "assert.isOk(READY);\nassert.isOk(READY);",
    position: 1,
    form: undefined,
  },
  {
    name: "a call with no arguments repeated",
    statementsText: "heldRead();\nheldRead();",
    position: 1,
    form: undefined,
  },
  {
    name: "a build first made inside a function the test passes on",
    statementsText: 'run(() => createRepoPath("src/a.ts"));\ncreateRepoPath("src/a.ts");',
    position: 1,
    form: undefined,
  },
  {
    name: "a written-out value that is not a call",
    statementsText: '"src/a.ts";\n"src/a.ts";',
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
      assert(syntaxApi.isExpressionStatement(registration));
      assert(syntaxApi.isCallExpression(registration.expression));
      const [, callback] = registration.expression.arguments;
      assert(syntaxApi.isArrowFunction(callback));
      assert(syntaxApi.isBlock(callback.body));
      const statement = callback.body.statements[position];
      assert(syntaxApi.isExpressionStatement(statement));

      const found = findValueBuiltTwiceForm({ syntaxApi, node: statement.expression });

      expect(found).toEqual(form);
    },
  );

  it("names no form for a build repeated inside a function the test passes on", async () => {
    const source =
      'it("builds", () => {\n  run(() => {\n    createRepoPath("src/a.ts");\n    createRepoPath("src/a.ts");\n  });\n});\n';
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
    assert(syntaxApi.isExpressionStatement(registration));
    assert(syntaxApi.isCallExpression(registration.expression));
    const [, callback] = registration.expression.arguments;
    assert(syntaxApi.isArrowFunction(callback));
    assert(syntaxApi.isBlock(callback.body));
    const [run] = callback.body.statements;
    assert(syntaxApi.isExpressionStatement(run));
    assert(syntaxApi.isCallExpression(run.expression));
    const [passedOn] = run.expression.arguments;
    assert(syntaxApi.isArrowFunction(passedOn));
    assert(syntaxApi.isBlock(passedOn.body));
    const [, repeated] = passedOn.body.statements;
    assert(syntaxApi.isExpressionStatement(repeated));

    const found = findValueBuiltTwiceForm({ syntaxApi, node: repeated.expression });

    expect(found).toBeUndefined();
  });

  it("names no form for a build repeated outside a test", async () => {
    const source = 'createRepoPath("src/a.ts");\ncreateRepoPath("src/a.ts");\n';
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
    assert(syntaxApi.isExpressionStatement(repeated));

    const found = findValueBuiltTwiceForm({ syntaxApi, node: repeated.expression });

    expect(found).toBeUndefined();
  });
});
