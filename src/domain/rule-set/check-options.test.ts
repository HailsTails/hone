import { assert, describe, expect, it } from "vitest";

import { positionalDestructureOptions, resolveCheckOptions } from "./check-options.ts";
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

describe("positionalDestructureOptions", () => {
  it("fixes the most entries a destructure pairs by position at five", () => {
    expect(positionalDestructureOptions).toEqual({ maximumEntries: 5 });
  });
});
