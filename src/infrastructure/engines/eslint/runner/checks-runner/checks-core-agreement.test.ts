import { describe, expect, it } from "vitest";

import type { MisnamedRuleId as CoreMisnamedRuleId } from "../../../../../domain/runner/checks-run-report.ts";
import type { ChecksRunFailure as CoreChecksRunFailure } from "../../../protocol/checks/checks-runner-types.ts";
import type { Equal } from "../../../protocol/runner-module/type-equality.ts";
import type { ChecksRunFailure, MisnamedRuleId } from "./checks-run-types.ts";

describe("the runner's local copies of what core defines", () => {
  it("agrees with core on the failure and the misnamed id the runner reports, checked where the types are compared", () => {
    const isChecksRunFailureAgreed: Equal<ChecksRunFailure, CoreChecksRunFailure> = true;
    const isMisnamedRuleIdAgreed: Equal<MisnamedRuleId, CoreMisnamedRuleId> = true;

    const agreements = [isChecksRunFailureAgreed, isMisnamedRuleIdAgreed];

    expect(agreements).toEqual([true, true]);
  });
});
