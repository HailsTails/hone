import { assert, describe, expect, it } from "vitest";

import { defaultTypeScriptPeers, loadParsePort } from "./typescript-toolchain.ts";

const loadedParsePort = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});
const TWO_STATEMENTS = "const a = 1;\nconst b = 2;\n";

describe("the parse port loaded from the development install's typescript", () => {
  it("loads TypeScript 6", () => {
    assert(loadedParsePort.outcome === "ok");

    const version = loadedParsePort.value.syntaxApi.version;

    expect(version).toMatch(/^6\./);
  });

  it("parses the given source under the given file name", () => {
    assert(loadedParsePort.outcome === "ok");
    const port = loadedParsePort.value;

    const tree = port.parse({ fileName: "src/a.ts", source: TWO_STATEMENTS });

    expect({ fileName: tree.fileName, text: tree.text }).toEqual({
      fileName: "src/a.ts",
      text: TWO_STATEMENTS,
    });
  });

  it("lists a tree's direct children in source order", () => {
    assert(loadedParsePort.outcome === "ok");
    const port = loadedParsePort.value;
    const tree = port.parse({ fileName: "src/a.ts", source: TWO_STATEMENTS });

    const children = port.children({ node: tree });
    const [first, second, end] = children;
    assert.isDefined(first);
    assert.isDefined(second);
    assert.isDefined(end);

    expect(children).toHaveLength(3);
    expect(first.kind).toBe(port.syntaxApi.SyntaxKind.VariableStatement);
    expect(first.pos).toBe(0);
    expect(second.kind).toBe(port.syntaxApi.SyntaxKind.VariableStatement);
    expect(second.pos).toBe(12);
    expect(end.kind).toBe(port.syntaxApi.SyntaxKind.EndOfFileToken);
  });

  it("points a top-level node's parent at its tree", () => {
    assert(loadedParsePort.outcome === "ok");
    const port = loadedParsePort.value;
    const tree = port.parse({ fileName: "src/a.ts", source: TWO_STATEMENTS });

    const [child] = port.children({ node: tree });
    assert.isDefined(child);

    expect(child.parent).toBe(tree);
  });
});
