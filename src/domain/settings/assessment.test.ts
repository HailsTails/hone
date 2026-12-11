import { describe, expect, it } from "vitest";

import type { CheckForfeiture } from "../records/answering/counted-checks.ts";
import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import {
  type Assessment,
  assessmentInEffect,
  checksUnderForfeiture,
  type ForfeitureAssessment,
} from "./assessment.ts";
import type { ListedAddress } from "./listed-address.ts";

const HARD_ADDRESS: ListedAddress = {
  ruleSet: TOOL_RULE_SET,
  check: "long-function#function-length",
};

const CHEAP_ADDRESS: ListedAddress = {
  ruleSet: TOOL_RULE_SET,
  check: "deep-nesting#nesting-depth",
};

const HARD_CHECK: CheckForfeiture = { address: HARD_ADDRESS, forfeiture: "no-new-findings" };

const CHEAP_CHECK: CheckForfeiture = { address: CHEAP_ADDRESS };

describe("assessmentInEffect", () => {
  it.each<ForfeitureAssessment>(["elsewhere", "no-new-findings"])(
    "is the configured %s when no forfeiture is requested for the run",
    (forfeiture) => {
      const inEffect = assessmentInEffect({
        requested: { forfeiture: undefined },
        configured: { forfeiture },
      });

      expect(inEffect).toEqual({ forfeiture });
    },
  );

  it.each<[ForfeitureAssessment, ForfeitureAssessment]>([
    ["this-run", "elsewhere"],
    ["elsewhere", "this-run"],
    ["elsewhere", "elsewhere"],
    ["no-new-findings", "this-run"],
    ["this-run", "no-new-findings"],
  ])("is the requested forfeiture %s over the configured %s", (requested, configured) => {
    const expected: Assessment = { forfeiture: requested };

    const inEffect = assessmentInEffect({
      requested: { forfeiture: requested },
      configured: { forfeiture: configured },
    });

    expect(inEffect).toEqual(expected);
  });
});

describe("checksUnderForfeiture", () => {
  it("keeps each check's own forfeiture when no forfeiture is requested for the run", () => {
    const checks = checksUnderForfeiture({
      requested: { forfeiture: undefined },
      checks: [HARD_CHECK, CHEAP_CHECK],
    });

    expect(checks).toEqual([HARD_CHECK, CHEAP_CHECK]);
  });

  it.each<ForfeitureAssessment>(["this-run", "elsewhere", "no-new-findings"])(
    "drops every check's own forfeiture when %s is requested for the run",
    (forfeiture) => {
      const checks = checksUnderForfeiture({
        requested: { forfeiture },
        checks: [HARD_CHECK, CHEAP_CHECK],
      });

      expect(checks).toEqual([{ address: HARD_ADDRESS }, { address: CHEAP_ADDRESS }]);
    },
  );
});
