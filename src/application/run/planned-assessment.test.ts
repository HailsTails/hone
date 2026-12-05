import { assert, describe, expect, it } from "vitest";

import { createCommit } from "../../domain/repository/commit.ts";
import { createPlannedAssessment } from "./planned-assessment.ts";

describe("createPlannedAssessment", () => {
  it("plans this-run", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "this-run" },
      baseRequest: { kind: "none" },
      base: { measured: "no", base: { state: "not-given" } },
    });

    expect(planned).toEqual({ outcome: "ok", value: { forfeiture: "this-run" } });
  });

  it("plans elsewhere", () => {
    const changesSinceCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(changesSinceCommit.outcome === "ok");
    const recordsAtCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(recordsAtCommit.outcome === "ok");

    const planned = createPlannedAssessment({
      assessment: { forfeiture: "elsewhere" },
      baseRequest: { kind: "commit", revision: "origin/main" },
      base: {
        measured: "yes",
        changesSince: changesSinceCommit.value,
        recordsAt: recordsAtCommit.value,
        provenance: "in-history",
      },
    });

    expect(planned).toEqual({ outcome: "ok", value: { forfeiture: "elsewhere" } });
  });

  it("verifies the landing of no-new-findings against a remote's default branch point", () => {
    const branchPointCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(branchPointCommit.outcome === "ok");

    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      baseRequest: { kind: "default-branch", remote: "upstream" },
      base: {
        measured: "yes",
        changesSince: branchPointCommit.value,
        recordsAt: branchPointCommit.value,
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
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      baseRequest: { kind: "target", target: "refs/remotes/origin/HEAD" },
      base: {
        measured: "yes",
        changesSince: baseCommit.value,
        recordsAt: baseCommit.value,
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
    const changesSinceCommit = createCommit(
      "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
    );
    assert(changesSinceCommit.outcome === "ok");
    const recordsAtCommit = createCommit(
      "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
    );
    assert(recordsAtCommit.outcome === "ok");

    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      baseRequest: {
        kind: "commit",
        revision: "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
      },
      base: {
        measured: "yes",
        changesSince: changesSinceCommit.value,
        recordsAt: recordsAtCommit.value,
        provenance: "in-history",
      },
    });

    expect(planned).toEqual({
      outcome: "ok",
      value: { forfeiture: "no-new-findings", landing: { kind: "verified" } },
    });
  });

  it("verifies the landing of no-new-findings against a full commit written in capitals in HEAD's history", () => {
    const changesSinceCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(changesSinceCommit.outcome === "ok");
    const recordsAtCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(recordsAtCommit.outcome === "ok");

    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      baseRequest: { kind: "commit", revision: "1234567890ABCDEF1234567890ABCDEF12345678" },
      base: {
        measured: "yes",
        changesSince: changesSinceCommit.value,
        recordsAt: recordsAtCommit.value,
        provenance: "in-history",
      },
    });

    expect(planned).toEqual({
      outcome: "ok",
      value: { forfeiture: "no-new-findings", landing: { kind: "verified" } },
    });
  });

  it("plans the landing of no-new-findings outside HEAD's history when the full commit is outside it", () => {
    const changesSinceCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(changesSinceCommit.outcome === "ok");
    const recordsAtCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(recordsAtCommit.outcome === "ok");

    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      baseRequest: { kind: "commit", revision: "1234567890abcdef1234567890abcdef12345678" },
      base: {
        measured: "yes",
        changesSince: changesSinceCommit.value,
        recordsAt: recordsAtCommit.value,
        provenance: "outside-history",
        revision: "origin/main",
      },
    });

    expect(planned).toEqual({
      outcome: "ok",
      value: {
        forfeiture: "no-new-findings",
        landing: { kind: "outside-history", revision: "1234567890abcdef1234567890abcdef12345678" },
      },
    });
  });

  it("leaves the landing of no-new-findings unmeasured when the full commit cannot be read", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      baseRequest: { kind: "commit", revision: "1234567890abcdef1234567890abcdef12345678" },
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
        baseRequest: { kind: "commit", revision },
        base: { measured: "no", base: { state: "not-given" } },
      });

      expect(planned).toEqual({
        outcome: "failed",
        error: { context: "shared", failure: { kind: "landing-revision-required" } },
      });
    },
  );

  it("verifies the landing of no-new-findings against a target's branch point", () => {
    const branchPointCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(branchPointCommit.outcome === "ok");

    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      baseRequest: { kind: "target", target: "refs/remotes/origin/HEAD" },
      base: {
        measured: "yes",
        changesSince: branchPointCommit.value,
        recordsAt: branchPointCommit.value,
        provenance: "branch-point",
        target: "refs/remotes/origin/HEAD",
      },
    });

    expect(planned).toEqual({
      outcome: "ok",
      value: { forfeiture: "no-new-findings", landing: { kind: "verified" } },
    });
  });

  it("refuses no-new-findings with no base given", () => {
    const planned = createPlannedAssessment({
      assessment: { forfeiture: "no-new-findings" },
      baseRequest: { kind: "none" },
      base: { measured: "no", base: { state: "not-given" } },
    });

    expect(planned).toEqual({
      outcome: "failed",
      error: { context: "shared", failure: { kind: "landing-revision-required" } },
    });
  });
});
