import { describe, expect, it } from "vitest";

import { pieceFaultSchema } from "./piece-fault-schema.ts";

describe("pieceFaultSchema", () => {
  it.each([
    { kind: "piece-text", text: "the banned list is empty" },
    { kind: "parser-text", parser: "json", text: "Unexpected token }" },
    { kind: "unconverted", text: "the observer is not a function" },
    {
      kind: "setting-declaration-refused",
      check: "team-let#let",
      refusal: { kind: "choices-on-a-list", setting: "banned", settingKind: "text-list" },
    },
    { kind: "plugin-unloadable", path: "/install/plugin.ts", detail: "SyntaxError" },
    {
      kind: "plugin-invalid",
      path: "/install/plugin.ts",
      fields: [
        {
          kind: "field-refused",
          path: ["default", "rules"],
          refusal: { kind: "wrong-type", type: "object" },
        },
      ],
    },
    {
      kind: "settings-refused",
      fields: [{ kind: "field-refused", path: ["rule"], refusal: { kind: "missing" } }],
    },
    {
      kind: "check-on-another-engine",
      address: "symptom-a#check-b",
      engine: "oxlint",
      runner: "eslint",
    },
    { kind: "oxlint-plugin-on-team-check", address: "symptom-a#check-b" },
    { kind: "oxlint-naming-options-typed", address: "symptom-a#check-b" },
    {
      kind: "oxlint-rule-reads-no-types",
      rule: "eslint/no-console",
      untyped: ["eslint/max-params"],
    },
    { kind: "root-not-absolute" },
    { kind: "on-another-root" },
    {
      kind: "piece-declaration-refused",
      check: "ambient-randomness#direct-call",
      fields: [
        {
          kind: "field-refused",
          path: ["checkSettings", "edition"],
          refusal: { kind: "setting-reserved-for-editions" },
        },
      ],
    },
    { kind: "implementation-held-elsewhere" },
    { kind: "namespace-reserved", namespace: "hone" },
    { kind: "namespace-held-by-hone", namespace: "hone-x", ruleSet: "acme", prefix: "acme-" },
    { kind: "namespace-not-owned", namespace: "loops", ruleSet: "acme", prefix: "acme-" },
    { kind: "rule-selected-twice", namespace: "acme", rule: "no-loops" },
    { kind: "piece-rule-missing", rule: "no-loops" },
    { kind: "rule-missing", reuses: "eslint", rule: "no-loops" },
    { kind: "source-unread", reuses: "typescript-eslint", rule: "no-loops" },
    { kind: "rule-needs-types", reuses: "typescript-eslint", rule: "await-thenable" },
    {
      kind: "piece-module-unloadable",
      path: "/install/infrastructure/engines/walker/loop-keyword/loop-statement/first.ts",
      detail: "SyntaxError",
    },
    {
      kind: "walker-answer-refused",
      contract: "hits",
      fields: [{ kind: "field-refused", path: [], refusal: { kind: "wrong-type", type: "array" } }],
    },
    { kind: "typed-answer-without-types" },
    { kind: "untyped-answer-with-types", answered: "syntax" },
    { kind: "hit-outside-bindings", check: "example#second-check" },
  ])("reads a piece fault of $kind back with its data", (fault) => {
    const parsed = pieceFaultSchema.safeParse(fault);

    expect(parsed).toEqual({ success: true, data: fault });
  });

  it("refuses an engine Hone doesn't run", () => {
    const fault = {
      kind: "check-on-another-engine",
      address: "symptom-a#check-b",
      engine: "stylelint",
      runner: "eslint",
    };

    const parsed = pieceFaultSchema.safeParse(fault);

    expect(parsed.success).toBe(false);
  });
});
