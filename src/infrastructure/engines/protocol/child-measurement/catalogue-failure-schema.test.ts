import { assert, describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../../../../domain/rule-set/clause-address.ts";
import { catalogueFailureSchema, catalogueFileFailureSchema } from "./catalogue-failure-schema.ts";

describe("catalogueFailureSchema", () => {
  it.each([
    { kind: "catalogue-not-read", path: "/install/rules", reason: { reason: "absent" } },
    {
      kind: "catalogue-not-read",
      path: "/install/rules",
      reason: {
        reason: "unreadable",
        failure: { kind: "file-unreadable", path: "/install/rules/casts.json", detail: "EACCES" },
      },
    },
    {
      kind: "catalogue-not-read",
      path: "/install/rules",
      reason: {
        reason: "unreadable",
        failure: { kind: "rule-set-not-upgraded", path: "/install" },
      },
    },
    { kind: "symptom-unheld", symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" } },
  ])("reads back a catalogue failure of kind $kind", (failure) => {
    const parsed = catalogueFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses a catalogue unread for a reason the catalogue does not give", () => {
    const parsed = catalogueFailureSchema.safeParse({
      kind: "catalogue-not-read",
      path: "/install/rules",
      reason: { reason: "moved" },
    });
    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert(issue !== undefined);

    expect(issue.path).toEqual(["reason", "reason"]);
  });

  it("refuses a catalogue unreadable for a failure no catalogue read meets", () => {
    const parsed = catalogueFailureSchema.safeParse({
      kind: "catalogue-not-read",
      path: "/install/rules",
      reason: { reason: "unreadable", failure: { kind: "unknown-rule-set", name: "acme" } },
    });
    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert(issue !== undefined);

    expect(issue.path).toEqual(["reason", "failure", "kind"]);
  });
});

describe("catalogueFileFailureSchema", () => {
  it("refuses a file failure no catalogue read meets", () => {
    const parsed = catalogueFileFailureSchema.safeParse({
      kind: "file-unwritable",
      path: "/install/rules/casts.json",
      detail: "EACCES",
    });
    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert(issue !== undefined);

    expect(issue.path).toEqual(["kind"]);
  });
});
