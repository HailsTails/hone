import { assert, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../../../domain/rule-set/clause-address.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { defaultTypeScriptPeers, loadParsePort } from "../toolchain/typescript-toolchain.ts";
import { createLandingDirectivesReader } from "./landing-type-directives.ts";

it("reads every comment of a landing text and attributes its type directives to the walker checks that name them", async () => {
  const loadedParsePort = await loadParsePort({
    peers: defaultTypeScriptPeers({
      installRoot: `${import.meta.dirname}/../../../../../..`,
      installForm: "source",
    }),
  });
  const typeNocheck = "@ts-" + "nocheck";
  const typeExpectation = "@ts-expect-" + "error";
  assert(loadedParsePort.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const order = createRepoPath("src/order.ts");
  assert(order.outcome === "ok");
  const readLanding = createLandingDirectivesReader({ parse: loadedParsePort.value });
  const text = `// ${typeNocheck}\nconst a = 1;\nconst b = { c: 2 /* d */ };\n// ${typeExpectation}\nexport const e = a as never;\n`;
  const binding = {
    address: "claimed-type#unlisted-cast-site",
    ruleSet: TOOL_RULE_SET,
    engine: "walker",
    anchor: { kind: "file" },
    pieceRoot: "/install/walker/claimed-type/unlisted-cast-site",
    settings: { module: "piece.ts", escapingDirectives: [typeNocheck, typeExpectation] },
    settingValues: {},
    edition: firstEdition.value,
  } as const;

  const read = readLanding({ file: order.value, text, bindings: [binding] });

  expect(read).toEqual({
    comments: [
      { text: "// @ts-nocheck", line: 1, column: 1 },
      { text: "/* d */", line: 3, column: 18 },
      { text: "// @ts-expect-error", line: 4, column: 1 },
    ],
    exceptions: [
      {
        kind: "inline-disable",
        check: "claimed-type#unlisted-cast-site",
        file: "src/order.ts",
        line: 1,
        text: "// @ts-nocheck",
        reach: "one-check",
        extent: "to-end-of-file",
      },
      {
        kind: "inline-disable",
        check: "claimed-type#unlisted-cast-site",
        file: "src/order.ts",
        line: 4,
        text: "// @ts-expect-error",
        reach: "one-check",
        extent: "lines",
      },
    ],
  });
});
