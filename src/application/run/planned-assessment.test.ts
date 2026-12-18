import { describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import type { ListedAddress } from "../../domain/settings/listed-address.ts";
import { createPlannedAssessment } from "./planned-assessment.ts";

const LONG_FUNCTION: ListedAddress = {
  ruleSet: TOOL_RULE_SET,
  check: "long-function#function-length",
};

const DEEP_NESTING: ListedAddress = { ruleSet: TOOL_RULE_SET, check: "deep-nesting#nesting-depth" };

const TANGLED_FUNCTION: ListedAddress = {
  ruleSet: TOOL_RULE_SET,
  check: "long-function#cognitive-complexity",
};

const LANDING_COMMIT = "1234567890abcdef1234567890abcdef12345678";

describe("createPlannedAssessment", () => {
  it("plans this-run", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "this-run" },
      baseRequest: { kind: "none" },
      checks: [],
    });

    expect(planned).toEqual({ outcome: "ok", value: { forfeiture: "this-run" } });
  });

  it("plans elsewhere", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "elsewhere" },
      baseRequest: { kind: "commit", revision: "origin/main" },
      checks: [],
    });

    expect(planned).toEqual({ outcome: "ok", value: { forfeiture: "elsewhere" } });
  });

  it("plans no-new-findings against a remote's default branch point", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      baseRequest: { kind: "default-branch", remote: "upstream" },
      checks: [],
    });

    expect(planned).toEqual({ outcome: "ok", value: { forfeiture: "no-new-findings" } });
  });

  it("plans no-new-findings against a target's branch point", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      baseRequest: { kind: "target", target: "refs/remotes/origin/HEAD" },
      checks: [],
    });

    expect(planned).toEqual({ outcome: "ok", value: { forfeiture: "no-new-findings" } });
  });

  it.each([
    "1234567890abcdef1234567890abcdef12345678",
    "1234567890ABCDEF1234567890ABCDEF12345678",
    "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
  ])("plans no-new-findings against the full commit %s", (revision) => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      baseRequest: { kind: "commit", revision },
      checks: [],
    });

    expect(planned).toEqual({ outcome: "ok", value: { forfeiture: "no-new-findings" } });
  });

  it.each(["origin/main", "HEAD", "1234567", "1234567890abcdef1234567890abcdef1234567"])(
    "refuses no-new-findings against the commit %s, which is not a full commit name",
    (revision) => {
      const planned = createPlannedAssessment({
        assessment: { forfeiture: "no-new-findings" },
        baseRequest: { kind: "commit", revision },
        checks: [],
      });

      expect(planned).toEqual({
        outcome: "failed",
        error: { context: "settings", failure: { kind: "landing-revision-required" } },
      });
    },
  );

  it("refuses no-new-findings with no base given", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      baseRequest: { kind: "none" },
      checks: [],
    });

    expect(planned).toEqual({
      outcome: "failed",
      error: { context: "settings", failure: { kind: "landing-revision-required" } },
    });
  });

  it("plans this-run when every check is overridden to pay on touch", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      baseRequest: { kind: "none" },
      checks: [{ address: LONG_FUNCTION, forfeiture: "this-run" }],
    });

    expect(planned).toEqual({ outcome: "ok", value: { forfeiture: "this-run" } });
  });

  it("plans no-new-findings for every check when every check is overridden to it", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "this-run" },
      baseRequest: { kind: "commit", revision: LANDING_COMMIT },
      checks: [{ address: LONG_FUNCTION, forfeiture: "no-new-findings" }],
    });

    expect(planned).toEqual({ outcome: "ok", value: { forfeiture: "no-new-findings" } });
  });

  it("plans no-new-findings for only the checks that count, holding a symptom whole only when all its checks count", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "this-run" },
      baseRequest: { kind: "commit", revision: LANDING_COMMIT },
      checks: [
        { address: LONG_FUNCTION, forfeiture: "no-new-findings" },
        { address: TANGLED_FUNCTION },
        { address: DEEP_NESTING, forfeiture: "no-new-findings" },
      ],
    });

    expect(planned).toEqual({
      outcome: "ok",
      value: {
        forfeiture: "no-new-findings",
        counted: {
          checks: new Set(["long-function#function-length", "deep-nesting#nesting-depth"]),
          symptoms: new Set(["deep-nesting"]),
        },
      },
    });
  });

  it("refuses a no-new-findings override with no base given", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "this-run" },
      baseRequest: { kind: "none" },
      checks: [
        { address: LONG_FUNCTION, forfeiture: "no-new-findings" },
        { address: DEEP_NESTING },
      ],
    });

    expect(planned).toEqual({
      outcome: "failed",
      error: { context: "settings", failure: { kind: "landing-revision-required" } },
    });
  });

  it("plans elsewhere whatever the overrides say", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "elsewhere" },
      baseRequest: { kind: "none" },
      checks: [{ address: LONG_FUNCTION, forfeiture: "no-new-findings" }],
    });

    expect(planned).toEqual({ outcome: "ok", value: { forfeiture: "elsewhere" } });
  });
});
