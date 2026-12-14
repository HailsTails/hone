import { assert, describe, expect, it } from "vitest";

import {
  defaultTypeScriptPeers,
  loadParsePort,
  typeScriptPeersNamed,
} from "../toolchain/typescript-toolchain.ts";
import { findSatisfiesOperand } from "./syntax-satisfies.ts";

describe("findSatisfiesOperand", () => {
  it("finds the operand of a satisfies expression", async () => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const tree = syntaxApi.createSourceFile(
      "input.ts",
      "readOrder() satisfies Order;",
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [statement] = tree.statements;
    assert(statement !== undefined && syntaxApi.isExpressionStatement(statement));
    assert(syntaxApi.isSatisfiesExpression(statement.expression));

    const found = findSatisfiesOperand({ syntaxApi, node: statement.expression });

    expect(found).toBe(statement.expression.expression);
  });

  it("finds no operand of another expression", async () => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const tree = syntaxApi.createSourceFile(
      "input.ts",
      "readOrder() as Order;",
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [statement] = tree.statements;
    assert(statement !== undefined && syntaxApi.isExpressionStatement(statement));

    const found = findSatisfiesOperand({ syntaxApi, node: statement.expression });

    expect(found).toBeUndefined();
  });

  it("finds no operand on the TypeScript 4.8.4 floor, which has no satisfies", async () => {
    const loaded = await loadParsePort({
      peers: typeScriptPeersNamed({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
        packageName: "typescript-floor",
      }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const tree = syntaxApi.createSourceFile(
      "input.ts",
      "readOrder() as Order;",
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [statement] = tree.statements;
    assert(statement !== undefined && syntaxApi.isExpressionStatement(statement));

    const found = findSatisfiesOperand({ syntaxApi, node: statement.expression });

    expect(found).toBeUndefined();
  });
});
