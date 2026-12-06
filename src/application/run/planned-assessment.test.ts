import { describe, expect, it } from "vitest";

import { createPlannedAssessment } from "./planned-assessment.ts";

describe("createPlannedAssessment", () => {
  it("plans this-run", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "this-run" },
      baseRequest: { kind: "none" },
    });

    expect(planned).toEqual({ outcome: "ok", value: { forfeiture: "this-run" } });
  });

  it("plans elsewhere", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "elsewhere" },
      baseRequest: { kind: "commit", revision: "origin/main" },
    });

    expect(planned).toEqual({ outcome: "ok", value: { forfeiture: "elsewhere" } });
  });

  it("plans no-new-findings against a remote's default branch point", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      baseRequest: { kind: "default-branch", remote: "upstream" },
    });

    expect(planned).toEqual({ outcome: "ok", value: { forfeiture: "no-new-findings" } });
  });

  it("plans no-new-findings against a target's branch point", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      baseRequest: { kind: "target", target: "refs/remotes/origin/HEAD" },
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
    });

    expect(planned).toEqual({ outcome: "ok", value: { forfeiture: "no-new-findings" } });
  });

  it.each(["origin/main", "HEAD", "1234567", "1234567890abcdef1234567890abcdef1234567"])(
    "refuses no-new-findings against the commit %s, which is not a full commit name",
    (revision) => {
      const planned = createPlannedAssessment({
        assessment: { forfeiture: "no-new-findings" },
        baseRequest: { kind: "commit", revision },
      });

      expect(planned).toEqual({
        outcome: "failed",
        error: { context: "shared", failure: { kind: "landing-revision-required" } },
      });
    },
  );

  it("refuses no-new-findings with no base given", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      baseRequest: { kind: "none" },
    });

    expect(planned).toEqual({
      outcome: "failed",
      error: { context: "shared", failure: { kind: "landing-revision-required" } },
    });
  });
});
