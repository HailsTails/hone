import { assert, describe, expect, it } from "vitest";

import { ruleSetLayoutFailureSchema, ruleSetsFailureSchema } from "./rule-sets-failure-schema.ts";

describe("ruleSetsFailureSchema", () => {
  it.each([
    {
      kind: "rule-set-invalid",
      path: "/repo/acme/names.json",
      fault: { kind: "name-without-clause", name: "AC-9#gone", ruleSet: "acme" },
    },
    { kind: "rule-set-not-upgraded", path: "/repo/acme" },
    { kind: "unknown-rule-set", name: "acme" },
    { kind: "rule-set-half-upgraded", path: "/repo/acme", files: ["/repo/acme/a.json"] },
    { kind: "rule-sets-share-a-check", check: "loop-keyword#loops", ruleSets: ["hone", "acme"] },
  ])("reads back a rule sets failure of kind $kind", (failure) => {
    const parsed = ruleSetsFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses a kind no rule sets failure has", () => {
    const parsed = ruleSetsFailureSchema.safeParse({ kind: "rule-set-lost", path: "/repo/acme" });
    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert(issue !== undefined);

    expect(issue.path).toEqual(["kind"]);
  });
});

describe("ruleSetLayoutFailureSchema", () => {
  it("refuses a rule sets failure that is not about a rule set's layout", () => {
    const parsed = ruleSetLayoutFailureSchema.safeParse({ kind: "unknown-rule-set", name: "acme" });
    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert(issue !== undefined);

    expect(issue.path).toEqual(["kind"]);
  });
});
