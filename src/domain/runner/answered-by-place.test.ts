import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import { createRuleSetName } from "../rule-set/create-rule-set-name.ts";
import { createAnsweredByPlace, mapAnsweredByPlaceToHolding } from "./answered-by-place.ts";

describe("mapAnsweredByPlaceToHolding", () => {
  it.each([
    {
      file: "src/a.ts",
      ruleSet: TOOL_RULE_SET,
      symptom: "claimed-type",
      address: "claimed-type#cast-expressions",
      expected: "holds",
    },
    {
      file: "src/a.ts",
      ruleSet: TOOL_RULE_SET,
      symptom: "claimed-type",
      address: "claimed-type#assertion",
      expected: "does-not-hold",
    },
    {
      file: "src/b.ts",
      ruleSet: TOOL_RULE_SET,
      symptom: "claimed-type",
      address: "claimed-type#assertion",
      expected: "holds",
    },
    {
      file: "src/c.ts",
      ruleSet: TOOL_RULE_SET,
      symptom: "claimed-type",
      address: "claimed-type#cast-expressions",
      expected: "does-not-hold",
    },
    {
      file: "src/a.ts",
      ruleSet: TOOL_RULE_SET,
      symptom: "loop-keyword",
      address: "loop-keyword#loops",
      expected: "does-not-hold",
    },
  ] as const)(
    "checks the answer for $address of $ruleSet in $file",
    ({ file, ruleSet, symptom, address, expected }) => {
      const name = createRuleSetName("acme");
      assert(name.outcome === "ok");
      const aFile = createRepoPath("src/a.ts");
      assert(aFile.outcome === "ok");
      const bFile = createRepoPath("src/b.ts");
      assert(bFile.outcome === "ok");
      const answeredFile = createRepoPath(file);
      assert(answeredFile.outcome === "ok");
      const byPlace = createAnsweredByPlace({
        answered: [
          {
            ruleSet: TOOL_RULE_SET,
            file: aFile.value,
            symptom: "claimed-type",
            check: "cast-expressions",
          },
          { ruleSet: TOOL_RULE_SET, file: bFile.value, symptom: "claimed-type" },
          { ruleSet: { name: name.value }, file: aFile.value, symptom: "loop-keyword" },
        ],
      });

      const holding = mapAnsweredByPlaceToHolding({
        byPlace,
        file: answeredFile.value,
        ruleSet,
        symptom,
        address,
      });

      expect(holding).toBe(expected);
    },
  );

  it.each([
    {
      file: "src/a.ts",
      ruleSet: { name: "acme" },
      symptom: "claimed-type",
      address: "claimed-type#cast-expressions",
      expected: "does-not-hold",
    },
    {
      file: "src/a.ts",
      ruleSet: { name: "acme" },
      symptom: "loop-keyword",
      address: "loop-keyword#loops",
      expected: "holds",
    },
  ] as const)(
    "checks the answer for $address of $ruleSet in $file",
    ({ file, ruleSet, symptom, address, expected }) => {
      const name = createRuleSetName(ruleSet.name);
      assert(name.outcome === "ok");
      const aFile = createRepoPath("src/a.ts");
      assert(aFile.outcome === "ok");
      const bFile = createRepoPath("src/b.ts");
      assert(bFile.outcome === "ok");
      const answeredFile = createRepoPath(file);
      assert(answeredFile.outcome === "ok");
      const byPlace = createAnsweredByPlace({
        answered: [
          {
            ruleSet: TOOL_RULE_SET,
            file: aFile.value,
            symptom: "claimed-type",
            check: "cast-expressions",
          },
          { ruleSet: TOOL_RULE_SET, file: bFile.value, symptom: "claimed-type" },
          { ruleSet: { name: name.value }, file: aFile.value, symptom: "loop-keyword" },
        ],
      });

      const holding = mapAnsweredByPlaceToHolding({
        byPlace,
        file: answeredFile.value,
        ruleSet: { name: name.value },
        symptom,
        address,
      });

      expect(holding).toBe(expected);
    },
  );
});
