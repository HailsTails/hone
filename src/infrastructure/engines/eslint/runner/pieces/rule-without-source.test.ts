import { describe, expect, it } from "vitest";

import type { ReusedRulePort } from "./reused-rule-port.ts";
import { createSourcelessRulePort, RULE_WITHOUT_SOURCE } from "./rule-without-source.ts";

describe("RULE_WITHOUT_SOURCE", () => {
  it("visits no node, so it reports nothing wherever it is switched on", () => {
    const rule = RULE_WITHOUT_SOURCE;

    const visitor = rule.create({});

    expect(visitor).toEqual({});
  });
});

describe("createSourcelessRulePort", () => {
  it.each<{ readonly read: ReturnType<ReusedRulePort["read"]>; readonly kind: string }>([
    {
      kind: "the rule a read source holds",
      read: { outcome: "ok", value: { meta: { type: "suggestion" }, create: () => ({}) } },
    },
    {
      kind: "a rule a read source does not hold",
      read: {
        outcome: "failed",
        error: { kind: "rule-missing", reuses: "eslint", rule: "no-such-rule" },
      },
    },
  ])("gives back $kind as the port read it", ({ read }) => {
    const port = createSourcelessRulePort({ read: () => read });

    const given = port.read({ reuses: "eslint", rule: "no-such-rule" });

    expect(given).toBe(read);
  });

  it("gives the rule that reports nothing for a rule of a source that was not read", () => {
    const port = createSourcelessRulePort({
      read: (request) => ({ outcome: "failed", error: { kind: "source-unread", ...request } }),
    });

    const given = port.read({ reuses: "typescript-eslint", rule: "max-params" });

    expect(given).toEqual({ outcome: "ok", value: RULE_WITHOUT_SOURCE });
  });
});
