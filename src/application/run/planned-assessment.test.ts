import { describe, expect, it } from "vitest";

import type { BaseRequest } from "../../domain/repository/base-request.ts";
import { createPlannedAssessment } from "./planned-assessment.ts";

describe("createPlannedAssessment", () => {
  it("plans this-run", () => {
    const request: BaseRequest = { kind: "none" };

    const planned = createPlannedAssessment({ assessment: { forfeiture: "this-run" }, request });

    expect(planned).toEqual({ outcome: "ok", value: { forfeiture: "this-run" } });
  });

  it("plans elsewhere", () => {
    const request: BaseRequest = { kind: "commit", revision: "origin/main" };

    const planned = createPlannedAssessment({ assessment: { forfeiture: "elsewhere" }, request });

    expect(planned).toEqual({ outcome: "ok", value: { forfeiture: "elsewhere" } });
  });

  it("plans no-new-findings against a target's branch point", () => {
    const request: BaseRequest = { kind: "target", target: "refs/remotes/origin/HEAD" };

    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      request,
    });

    expect(planned).toEqual({ outcome: "ok", value: { forfeiture: "no-new-findings" } });
  });

  it.each([
    "1234567890abcdef1234567890abcdef12345678",
    "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
    "1234567890ABCDEF1234567890ABCDEF12345678",
  ])("plans no-new-findings against the full commit %s", (revision) => {
    const request: BaseRequest = { kind: "commit", revision };

    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      request,
    });

    expect(planned).toEqual({ outcome: "ok", value: { forfeiture: "no-new-findings" } });
  });

  it.each(["origin/main", "HEAD", "1234567", "1234567890abcdef1234567890abcdef1234567"])(
    "refuses no-new-findings against the commit %s, which is not a full commit name",
    (revision) => {
      const request: BaseRequest = { kind: "commit", revision };

      const planned = createPlannedAssessment({
        assessment: { forfeiture: "no-new-findings" },
        request,
      });

      expect(planned).toEqual({
        outcome: "failed",
        error: { context: "shared", failure: { kind: "landing-revision-required" } },
      });
    },
  );

  it("refuses no-new-findings with no base given", () => {
    const request: BaseRequest = { kind: "none" };

    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      request,
    });

    expect(planned).toEqual({
      outcome: "failed",
      error: { context: "shared", failure: { kind: "landing-revision-required" } },
    });
  });
});
