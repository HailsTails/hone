import { describe, expect, it, vi } from "vitest";

import {
  type ReadEvidence,
  readAnswer,
  readOwner,
  readRootCause,
  readWhys,
} from "./why-chain-parts.ts";

const WHY = {
  why: "why is the exception taken",
  because: "the matcher cannot express the tracker id",
  evidence: "a long enough sentence",
};

describe("readRootCause", () => {
  it.each([
    "Older tools still carry patterns written before the monorepo move gave them shared value types.",
    "`git grep -n slugPattern tools/` today still returns tools/audit/name-matcher.ts:14 and no import from packages/values.",
    "Older tools still carry pre-monorepo patterns, therefore the audit never adopted the shared slug type, therefore its matcher copied the branch-name validator's lowercase rule, therefore the audit refuses tracker ids in carve-out names.",
    "the gateway config omits the tracker id",
    "the testing harness never loaded the hook",
    "deadlines are stored as text in the tracker",
    "existing records carry no tracker id field",
    "no timeline was set for the migration",
    "the matcher outlived its naming scheme, an existing convention nobody revisited when the rule landed",
    "the port was introduced under a deadline that has since passed, and the temporary shape was never revisited",
    "the audit predates the rule and was left out of scope by the migration that introduced it",
    "the fixture shares a module-level cache, so the second case reads the first's state and the test was failing only in suite order",
  ])("takes the root cause %j, which only resembles a restatement", (rootCause) => {
    const reading = readRootCause({ rootCause });

    expect(reading).toEqual({ outcome: "ok", value: rootCause });
  });

  it.each(["   eleven char   ", "zzzzzzzzzzzzzzzz", "   "])(
    "finds the root cause %j to name none",
    (rootCause) => {
      const reading = readRootCause({ rootCause });

      expect(reading).toEqual({ outcome: "failed", error: [{ kind: "root-cause-missing" }] });
    },
  );

  it.each([
    "the gate was failing on every push",
    "the check were red on every push",
    "the ci is broken on every push",
    "the build are failing on every push",
    "the lint was red on every push",
    "the test is broken on every push",
    "the gate were broken on every push",
    "the check are red on every push",
    "there was no time to pay it down",
    "no time to pay the debt down",
    "we had no time to pay it down",
    "we ran out of time on this record",
    "it is out of scope for this record",
    "it was out of scope for this record",
    "out of scope for this record",
    "the existing code does it this way",
    "the existing convention does it this way",
    "the existing pattern does it this way",
    "an existing code path does it this way",
    "an existing convention does it this way",
    "an existing pattern does it this way",
    "a time constraint on this record",
    "the time constraint on this record",
    "a deadline on this record",
    "the deadline on this record",
    "because the gate was failing on every push",
    "because there was no time to pay it down",
    "because no time was left for the debt",
    "because we had no time to pay it down",
    "because we ran out of time on this record",
    "because it was out of scope for this record",
    "because out of scope work was deferred",
    "because the existing code does it this way",
    "because an existing pattern does it this way",
    "because the time constraint on this record",
    "because a deadline on this record",
    "Because of The Gate Was Failing on every push",
    "BECAUSE OF THERE WAS NO TIME TO PAY IT DOWN",
    "Because of no time left for the debt",
    "because of We Had No Time to pay it down",
    "Because Of we ran out of time on this record",
    "because of It Is Out Of Scope for this record",
    "BECAUSE OF OUT OF SCOPE WORK ON THIS RECORD",
    "Because of the Existing Convention here",
    "because of AN EXISTING CODE path here",
    "Because of A Time Constraint on this record",
    "BECAUSE OF THE DEADLINE ON THIS RECORD",
    "THE CI WAS RED ON EVERY PUSH",
    "Out Of Scope for this record",
    "The Deadline on this record",
    "gate was failing on every push",
    "ci was red on every push",
    "the tests were failing on every push",
    "checks are red on every push",
    "the builds were broken on main",
    "CI was red on every push",
    "there was no time",
    "no time before the gate closed",
    "We ran out of time.",
    "it was out of scope",
    "it is the existing code path here",
    "it was an existing pattern here",
    "it is existing code in this package",
    "existing convention in this package",
    "a existing pattern in this package",
    "time constraint on this record",
    "deadline pressure on the lane",
    "because of a deadline",
    "Because the gate was failing",
    "   the gate was failing on every push",
  ])("finds the root cause %j to restate the exception", (rootCause) => {
    const reading = readRootCause({ rootCause });

    expect(reading).toEqual({
      outcome: "failed",
      error: [{ kind: "root-cause-restates-the-exception" }],
    });
  });
});

describe("readOwner", () => {
  it("takes an owner of two characters", () => {
    const reading = readOwner({ owner: "HG" });

    expect(reading).toEqual({ outcome: "ok", value: "HG" });
  });

  it.each(["  H  ", undefined])("finds the owner %j to name none", (owner) => {
    const reading = readOwner({ owner });

    expect(reading).toEqual({ outcome: "failed", error: [{ kind: "owner-missing" }] });
  });
});

describe("readAnswer", () => {
  it("takes an answer of twelve characters", () => {
    const reading = readAnswer({ answer: "twelve chars", missing: { kind: "readback-missing" } });

    expect(reading).toEqual({ outcome: "ok", value: "twelve chars" });
  });

  it.each(["   eleven char   ", "  aaaaaaaaaaaaaaaa  ", undefined])(
    "finds %j to be missing, as the fault it was given",
    (answer) => {
      const reading = readAnswer({ answer, missing: { kind: "readback-missing" } });

      expect(reading).toEqual({ outcome: "failed", error: [{ kind: "readback-missing" }] });
    },
  );
});

describe("readWhys", () => {
  it("holds each why's own words, with the evidence its reader gives back", () => {
    const readEvidence = vi
      .fn<ReadEvidence>()
      .mockReturnValue({ outcome: "ok", value: "evidence read" });
    const read = { ...WHY, evidence: "evidence read" };

    const reading = readWhys({ drafts: [WHY, WHY, WHY, WHY, WHY], readEvidence });

    expect(reading).toEqual({ outcome: "ok", value: [read, read, read, read, read] });
    expect(readEvidence).toHaveBeenNthCalledWith(4, { evidence: WHY.evidence, position: 3 });
  });

  it.each([
    { name: "an empty question", part: { why: "" }, kind: "question-missing" },
    { name: "a question of only spaces", part: { why: "   " }, kind: "question-missing" },
    {
      name: "an answer of eleven characters padded with spaces",
      part: { because: "   eleven char   " },
      kind: "answer-missing",
    },
    {
      name: "an answer of one repeated character padded with spaces",
      part: { because: "  aaaaaaaaaaaaaaaa  " },
      kind: "answer-missing",
    },
  ] as const)("finds $name, at the why that has it", ({ part, kind }) => {
    const readEvidence = vi
      .fn<ReadEvidence>()
      .mockReturnValue({ outcome: "ok", value: "evidence read" });

    const reading = readWhys({
      drafts: [WHY, WHY, { ...WHY, ...part }, WHY, WHY],
      readEvidence,
    });

    expect(reading).toEqual({ outcome: "failed", error: [{ kind, position: 2 }] });
  });
});
