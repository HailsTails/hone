import { assert, describe, expect, it } from "vitest";

import { defaultTypeScriptPeers, loadParsePort } from "./typescript-toolchain.ts";

const DEVELOPMENT_PEERS = defaultTypeScriptPeers({
  installRoot: `${import.meta.dirname}/../../../../../..`,
  installForm: "source",
});

describe("the parse port loaded from the development install's typescript", () => {
  it("loads the typescript line the development install holds", async () => {
    const loadedParsePort = await loadParsePort({ peers: DEVELOPMENT_PEERS });

    assert(loadedParsePort.outcome === "ok");
    expect(loadedParsePort.value.syntaxApi.version).toMatch(/^6\./);
  });

  it("parses the given source under the given file name", async () => {
    const loadedParsePort = await loadParsePort({ peers: DEVELOPMENT_PEERS });
    assert(loadedParsePort.outcome === "ok");
    const source = "const a = 1;\nconst b = 2;\n";

    const tree = loadedParsePort.value.parse({ fileName: "src/a.ts", source });

    expect(tree.fileName).toBe("src/a.ts");
    expect(tree.text).toBe("const a = 1;\nconst b = 2;\n");
  });

  it("lists a tree's direct children in source order", async () => {
    const loadedParsePort = await loadParsePort({ peers: DEVELOPMENT_PEERS });
    assert(loadedParsePort.outcome === "ok");
    const port = loadedParsePort.value;
    const tree = port.parse({ fileName: "src/a.ts", source: "const a = 1;\nconst b = 2;\n" });

    const [first, second, end, ...rest] = port.children({ node: tree });

    assert(first !== undefined);
    assert(second !== undefined);
    assert(end !== undefined);
    expect(first.kind).toBe(port.syntaxApi.SyntaxKind.VariableStatement);
    expect(first.pos).toBe(0);
    expect(second.kind).toBe(port.syntaxApi.SyntaxKind.VariableStatement);
    expect(second.pos).toBe(12);
    expect(end.kind).toBe(port.syntaxApi.SyntaxKind.EndOfFileToken);
    expect(rest).toEqual([]);
  });

  it("points a top-level node's parent at its tree", async () => {
    const loadedParsePort = await loadParsePort({ peers: DEVELOPMENT_PEERS });
    assert(loadedParsePort.outcome === "ok");
    const port = loadedParsePort.value;
    const tree = port.parse({ fileName: "src/a.ts", source: "const a = 1;\nconst b = 2;\n" });

    const [first] = port.children({ node: tree });

    assert(first !== undefined);
    expect(first.parent).toBe(tree);
  });
});
