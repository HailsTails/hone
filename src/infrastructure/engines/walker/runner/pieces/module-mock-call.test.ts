import { assert, describe, expect, it } from "vitest";

import { defaultTypeScriptPeers, loadParsePort } from "../toolchain/typescript-toolchain.ts";
import { mapNodeToModuleMock } from "./module-mock-call.ts";

const loadedParse = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});
assert(loadedParse.outcome === "ok");
const { syntaxApi } = loadedParse.value;

describe("mapNodeToModuleMock", () => {
  it.each([
    { text: 'vi.mock("node:fs");', mocked: 'vi.mock("node:fs")' },
    { text: 'vi.mock("./order.ts", () => ({}));', mocked: 'vi.mock("./order.ts", () => ({}))' },
    { text: 'vi.spyOn(files, "read");', mocked: undefined },
    { text: 'jest.mock("node:fs");', mocked: undefined },
    { text: "mock();", mocked: undefined },
  ])("reads $text as mocking $mocked", ({ text, mocked }) => {
    const source = syntaxApi.createSourceFile(
      "input.test.ts",
      text,
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert(statement !== undefined && syntaxApi.isExpressionStatement(statement));

    const mock = mapNodeToModuleMock({ syntaxApi, node: statement.expression });

    expect(mock?.getText(source)).toBe(mocked);
  });
});
