import { assert, describe, expect, it } from "vitest";

import { defaultTypeScriptPeers, loadParsePort } from "../toolchain/typescript-toolchain.ts";
import {
  MODULE_MOCK_RECEIVERS,
  mapNodeToModuleMock,
  mapNodeToModuleMockThroughAssertion,
} from "./module-mock-call.ts";

const loadedParse = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

describe("MODULE_MOCK_RECEIVERS", () => {
  it("lists the objects whose methods mock a module", () => {
    expect(MODULE_MOCK_RECEIVERS).toEqual(["vi", "jest"]);
  });
});

describe("mapNodeToModuleMockThroughAssertion", () => {
  it("reads a Jest module mock on an assertion-wrapped receiver", () => {
    assert(loadedParse.outcome === "ok");
    const { syntaxApi } = loadedParse.value;
    const tree = syntaxApi.createSourceFile(
      "input.test.ts",
      "(jest as typeof jest).doMock('./store');",
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [statement] = tree.statements;
    assert.isDefined(statement);
    assert(syntaxApi.isExpressionStatement(statement));

    const mock = mapNodeToModuleMockThroughAssertion({
      syntaxApi,
      node: statement.expression,
      receiver: "jest",
    });

    expect(mock).toBe(statement.expression);
  });
});

describe("mapNodeToModuleMock", () => {
  it.each([
    { receiver: "vi", text: 'vi.mock("node:fs");', mocked: 'vi.mock("node:fs")' },
    {
      receiver: "vi",
      text: 'vi.mock("./order.ts", () => ({}));',
      mocked: 'vi.mock("./order.ts", () => ({}))',
    },
    { receiver: "jest", text: 'jest.mock("./store");', mocked: 'jest.mock("./store")' },
    { receiver: "jest", text: 'jest.doMock("./store");', mocked: 'jest.doMock("./store")' },
    {
      receiver: "jest",
      text: 'jest.unstable_mockModule("./store", () => ({}));',
      mocked: 'jest.unstable_mockModule("./store", () => ({}))',
    },
  ] as const)("$receiver reads $text as mocking $mocked", ({ receiver, text, mocked }) => {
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

    const mock = mapNodeToModuleMock({ syntaxApi, node: statement.expression, receiver });

    assert.isDefined(mock);

    const textAgain = mock.getText(source);

    expect(textAgain).toBe(mocked);
  });

  it.each([
    { receiver: "vi", text: 'vi.spyOn(files, "read");' },
    { receiver: "vi", text: 'jest.mock("node:fs");' },
    { receiver: "vi", text: "mock();" },
    { receiver: "jest", text: 'vi.mock("node:fs");' },
    { receiver: "jest", text: "jest.fn();" },
  ] as const)("$receiver reads $text as mocking no module", ({ receiver, text }) => {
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

    const mock = mapNodeToModuleMock({ syntaxApi, node: statement.expression, receiver });
    const throughAssertion = mapNodeToModuleMockThroughAssertion({
      syntaxApi,
      node: statement.expression,
      receiver,
    });

    expect([mock, throughAssertion]).toEqual([undefined, undefined]);
  });
});
