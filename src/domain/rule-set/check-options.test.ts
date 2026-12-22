import { assert, describe, expect, it } from "vitest";

import { resolveCheckOptions } from "./check-options.ts";
import { TOOL_RULE_SET } from "./clause-address.ts";
import { createEdition } from "./create-edition.ts";
import { createRuleSetName } from "./create-rule-set-name.ts";

describe("resolveCheckOptions", () => {
  it("selects skipped-test coverage by edition", () => {
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const twelfth = createEdition("12");
    assert(twelfth.outcome === "ok");

    const early = resolveCheckOptions({
      ruleSet: TOOL_RULE_SET,
      address: "test-switched-off#skipped-tests",
      edition: first.value,
    });
    const later = resolveCheckOptions({
      ruleSet: TOOL_RULE_SET,
      address: "test-switched-off#skipped-tests",
      edition: twelfth.value,
    });

    expect(early).toEqual({
      ruleSet: TOOL_RULE_SET,
      checkOptions: { kind: "skipped-tests", coverage: "skips-and-fixmes" },
    });
    expect(later).toEqual({
      ruleSet: TOOL_RULE_SET,
      checkOptions: { kind: "skipped-tests", coverage: "including-conditional-and-todo" },
    });
  });

  it.each<{
    readonly address:
      | "module-or-global-patched#module-mock-call"
      | "double-with-a-body#stub-implementation"
      | "answer-set-in-a-hook#hook-answer";
    readonly check: "module-mock-call" | "stub-implementation" | "hook-answer";
    readonly earlier: "1" | "2" | "3";
    readonly later: "2" | "3" | "4";
  }>([
    {
      address: "module-or-global-patched#module-mock-call",
      check: "module-mock-call",
      earlier: "3",
      later: "4",
    },
    {
      address: "double-with-a-body#stub-implementation",
      check: "stub-implementation",
      earlier: "2",
      later: "3",
    },
    { address: "answer-set-in-a-hook#hook-answer", check: "hook-answer", earlier: "1", later: "2" },
  ])(
    "selects assertion operands only from edition $later of $check",
    ({ address, check, earlier, later }) => {
      const direct = createEdition(earlier);
      const asserted = createEdition(later);
      assert(direct.outcome === "ok");
      assert(asserted.outcome === "ok");

      const directCheck = resolveCheckOptions({
        ruleSet: TOOL_RULE_SET,
        address,
        edition: direct.value,
      });
      const assertedCheck = resolveCheckOptions({
        ruleSet: TOOL_RULE_SET,
        address,
        edition: asserted.value,
      });

      expect([directCheck, assertedCheck]).toEqual([
        { ruleSet: TOOL_RULE_SET, checkOptions: { kind: "piece" } },
        { ruleSet: TOOL_RULE_SET, checkOptions: { kind: "assertion-operands", check } },
      ]);
    },
  );

  it("leaves a team rule set's own parameter-count check to that rule set", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const ruleSet = { name: team.value };
    const edition = createEdition("1");
    assert(edition.outcome === "ok");

    const options = resolveCheckOptions({
      ruleSet,
      address: "positional-parameters#parameter-count",
      edition: edition.value,
    });

    expect(options).toEqual({ ruleSet, checkOptions: { kind: "piece" } });
  });

  it("gives Hone's own rule set its fixed options for a check that has them", () => {
    const address = "rebinding#parameter-reassignment";
    const edition = createEdition("1");
    assert(edition.outcome === "ok");

    const options = resolveCheckOptions({
      ruleSet: TOOL_RULE_SET,
      address,
      edition: edition.value,
    });

    expect(options).toEqual({
      ruleSet: TOOL_RULE_SET,
      checkOptions: { kind: "parameter-reassignment", assignments: "binding" },
    });
  });

  it("gives Hone's own rule set no options for a check without them", () => {
    const address = "claimed-type#casts";
    const edition = createEdition("1");
    assert(edition.outcome === "ok");

    const options = resolveCheckOptions({
      ruleSet: TOOL_RULE_SET,
      address,
      edition: edition.value,
    });

    expect(options).toEqual({ ruleSet: TOOL_RULE_SET, checkOptions: { kind: "piece" } });
  });
});
