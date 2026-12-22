import { describe, expect, it } from "vitest";

import type { MisnamedRuleId as CoreMisnamedRuleId } from "../../../../../domain/runner/checks-run-report.ts";
import type { RunnerFailure as CoreRunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { Equal } from "../../../protocol/runner-module/type-equality.ts";
import type { ChecksRunFailure, MisnamedRuleId } from "./checks-run-types.ts";

describe("the runner's local copies of what core defines", () => {
  it("agrees with core on the failure and the misnamed id the runner reports, checked where the types are compared", () => {
    const isChecksRunFailureAgreed: Equal<ChecksRunFailure, CoreRunnerFailure> = true;
    const isMisnamedRuleIdAgreed: Equal<MisnamedRuleId, CoreMisnamedRuleId> = true;

    const agreements = [isChecksRunFailureAgreed, isMisnamedRuleIdAgreed];

    expect(agreements).toEqual([true, true]);
  });
});
