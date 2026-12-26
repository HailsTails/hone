import { describe, expect, it } from "vitest";

import { mapReusedRuleFailureToText } from "./reused-rule-failure-text.ts";
import type { ReusedRuleFailure } from "./reused-rule-port.ts";

describe("mapReusedRuleFailureToText", () => {
  it("names the reused rule and the source that does not hold it", () => {
    const failure: ReusedRuleFailure = {
      kind: "rule-missing",
      reuses: "typescript-eslint",
      rule: "no-such-rule",
    };

    const text = mapReusedRuleFailureToText({ failure });

    expect(text).toBe("the reused rule no-such-rule is not one typescript-eslint holds");
  });

  it("names the reused rule and the source this run did not read", () => {
    const failure: ReusedRuleFailure = {
      kind: "source-unread",
      reuses: "typescript-eslint",
      rule: "max-params",
    };

    const text = mapReusedRuleFailureToText({ failure });

    expect(text).toBe(
      "the reused rule max-params needs typescript-eslint, which this run did not read",
    );
  });

  it("names the reused rule that needs type information", () => {
    const failure: ReusedRuleFailure = {
      kind: "rule-needs-types",
      reuses: "typescript-eslint",
      rule: "no-floating-promises",
    };

    const text = mapReusedRuleFailureToText({ failure });

    expect(text).toMatch(/\bno-floating-promises\b/u);
  });
});
