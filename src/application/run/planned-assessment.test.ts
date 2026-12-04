import { describe, expect, it } from "vitest";

import { createCommit } from "../../domain/repository/commit.ts";
import { createPlannedAssessment } from "./planned-assessment.ts";

describe("createPlannedAssessment", () => {
  it("plans this-run", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "this-run" },
      request: { kind: "none" },
      base: { measured: "no", base: { state: "not-given" } },
    });

    expect(planned).toEqual({ outcome: "ok", value: { forfeiture: "this-run" } });
  });

  it("plans elsewhere", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "elsewhere" },
      request: { kind: "commit", revision: "origin/main" },
      base: {
        measured: "yes",
        changesSince: createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e"),
        recordsAt: createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e"),
        provenance: "in-history",
      },
    });

    expect(planned).toEqual({ outcome: "ok", value: { forfeiture: "elsewhere" } });
  });

  it("verifies the landing of no-new-findings against a full commit measured as a branch point", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      request: { kind: "commit", revision: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e" },
      base: {
        measured: "yes",
        changesSince: createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e"),
        recordsAt: createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e"),
        provenance: "branch-point",
        target: "refs/remotes/origin/HEAD",
      },
    });

    expect(planned).toEqual({
      outcome: "ok",
      value: { forfeiture: "no-new-findings", landing: { kind: "verified" } },
    });
  });

  it("verifies the landing of no-new-findings against a target's branch point", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      request: { kind: "target", target: "refs/remotes/origin/HEAD" },
      base: {
        measured: "yes",
        changesSince: createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e"),
        recordsAt: createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e"),
        provenance: "branch-point",
        target: "refs/remotes/origin/HEAD",
      },
    });

    expect(planned).toEqual({
      outcome: "ok",
      value: { forfeiture: "no-new-findings", landing: { kind: "verified" } },
    });
  });

  it("verifies the landing of no-new-findings against a full commit in HEAD's history", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      request: {
        kind: "commit",
        revision: "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
      },
      base: {
        measured: "yes",
        changesSince: createCommit(
          "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
        ),
        recordsAt: createCommit("1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef"),
        provenance: "in-history",
      },
    });

    expect(planned).toEqual({
      outcome: "ok",
      value: { forfeiture: "no-new-findings", landing: { kind: "verified" } },
    });
  });

  it("verifies the landing of no-new-findings against a full commit written in capitals in HEAD's history", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      request: { kind: "commit", revision: "1234567890ABCDEF1234567890ABCDEF12345678" },
      base: {
        measured: "yes",
        changesSince: createCommit("1234567890abcdef1234567890abcdef12345678"),
        recordsAt: createCommit("1234567890abcdef1234567890abcdef12345678"),
        provenance: "in-history",
      },
    });

    expect(planned).toEqual({
      outcome: "ok",
      value: { forfeiture: "no-new-findings", landing: { kind: "verified" } },
    });
  });

  it("leaves the landing of no-new-findings unverified when the full commit is outside HEAD's history", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      request: { kind: "commit", revision: "1234567890abcdef1234567890abcdef12345678" },
      base: {
        measured: "yes",
        changesSince: createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e"),
        recordsAt: createCommit("1234567890abcdef1234567890abcdef12345678"),
        provenance: "outside-history",
        revision: "origin/main",
      },
    });

    expect(planned).toEqual({
      outcome: "ok",
      value: {
        forfeiture: "no-new-findings",
        landing: { kind: "unverified", revision: "1234567890abcdef1234567890abcdef12345678" },
      },
    });
  });

  it("leaves the landing of no-new-findings unmeasured when the full commit cannot be read", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      request: { kind: "commit", revision: "1234567890abcdef1234567890abcdef12345678" },
      base: {
        measured: "no",
        base: {
          state: "git-failed",
          revision: "1234567890abcdef1234567890abcdef12345678",
          gitMessage: "fatal: bad object",
        },
      },
    });

    expect(planned).toEqual({
      outcome: "ok",
      value: { forfeiture: "no-new-findings", landing: { kind: "unmeasured" } },
    });
  });

  it.each(["origin/main", "HEAD", "1234567", "1234567890abcdef1234567890abcdef1234567"])(
    "refuses no-new-findings against the commit %s, which is not a full commit name",
    (revision) => {
      const planned = createPlannedAssessment({
        assessment: { forfeiture: "no-new-findings" },
        request: { kind: "commit", revision },
        base: { measured: "no", base: { state: "not-given" } },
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
      request: { kind: "none" },
      base: { measured: "no", base: { state: "not-given" } },
    });

    expect(planned).toEqual({
      outcome: "failed",
      error: { context: "shared", failure: { kind: "landing-revision-required" } },
    });
  });
});
