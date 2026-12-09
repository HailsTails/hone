import { assert, describe, expect, it } from "vitest";

import { defaultTypeScriptPeers, loadParsePort } from "../toolchain/typescript-toolchain.ts";
import { mapNodeToModuleMock } from "./module-mock-call.ts";

const loadedParse = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

describe("mapNodeToModuleMock", () => {
  it.each([
    { text: 'vi.mock("node:fs");', mocked: 'vi.mock("node:fs")' },
    { text: 'vi.mock("./order.ts", () => ({}));', mocked: 'vi.mock("./order.ts", () => ({}))' },
  ])("reads $text as mocking $mocked", ({ text, mocked }) => {
    assert(loadedParse.outcome === "ok");
    const { syntaxApi } = loadedParse.value;
    const source = syntaxApi.createSourceFile(
      "input.test.ts",
      text,
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(syntaxApi.isExpressionStatement(statement));

    const mock = mapNodeToModuleMock({ syntaxApi, node: statement.expression, receiver: "vi" });

    assert.isDefined(mock);

    const textAgain = mock.getText(source);

    expect(textAgain).toBe(mocked);
  });

  it.each([
    { text: 'vi.spyOn(files, "read");' },
    { text: 'jest.mock("node:fs");' },
    { text: "mock();" },
  ])("reads $text as mocking no module", ({ text }) => {
    assert(loadedParse.outcome === "ok");
    const { syntaxApi } = loadedParse.value;
    const source = syntaxApi.createSourceFile(
      "input.test.ts",
      text,
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(syntaxApi.isExpressionStatement(statement));

    const mock = mapNodeToModuleMock({ syntaxApi, node: statement.expression, receiver: "vi" });

    expect(mock).toBeUndefined();
  });
});
