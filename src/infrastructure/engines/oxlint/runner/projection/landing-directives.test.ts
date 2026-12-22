import { assert, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../../../domain/rule-set/clause-address.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { mapLandingToOxlintDirectives } from "./landing-directives.ts";

it("reads each landing comment's disable against the oxlint bindings, leaving other engines' bindings alone", () => {
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const order = createRepoPath("src/order.ts");
  assert(order.outcome === "ok");
  const binding = {
    ruleSet: TOOL_RULE_SET,
    engine: "oxlint",
    checkOptions: { kind: "piece" },
    address: "untyped-value#explicit-any",
    pieceRoot: "/install/explicit-any",
    anchor: { kind: "keyword", keyword: "any" },
    settings: { rule: "typescript/no-explicit-any" },
    checkSettings: {},
    edition: firstEdition.value,
  } as const;
  const walker = { ...binding, engine: "walker", address: "loop-keyword#loop-statement" } as const;
  const comments = [
    { text: "/* oxlint-disable typescript/no-explicit-any */", line: 1, column: 1 },
    { text: "// a plain comment", line: 2, column: 1 },
  ];

  const read = mapLandingToOxlintDirectives({
    file: order.value,
    comments,
    bindings: [binding, walker],
  });

  expect(read).toEqual({
    outcome: "ok",
    value: [
      {
        kind: "inline-disable",
        file: "src/order.ts",
        line: 1,
        text: "/* oxlint-disable typescript/no-explicit-any */",
        check: "untyped-value#explicit-any",
        reach: "one-check",
        extent: "to-end-of-file",
      },
    ],
  });
});
