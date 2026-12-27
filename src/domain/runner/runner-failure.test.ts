import { describe, expect, it } from "vitest";

import {
  createInvalidOutputFailure,
  createRejectedCallFailure,
  createToolFailure,
  mapFailureToFailures,
} from "./runner-failure.ts";

describe("createInvalidOutputFailure", () => {
  it("is a failed runner-invalid-output carrying the fault it is given", () => {
    const fault = {
      kind: "case-without-one-verdict",
      check: "loops#counted",
      caseName: "class",
    } as const;

    const failure = createInvalidOutputFailure({ fault });

    expect(failure).toEqual({
      outcome: "failed",
      error: { kind: "runner-invalid-output", detail: fault },
    });
  });
});

describe("createToolFailure", () => {
  it("is a failed tool-failed carrying the fault it is given", () => {
    const fault = { kind: "rule-without-check", ruleId: "acme/no-any" } as const;

    const failure = createToolFailure({ fault });

    expect(failure).toEqual({
      outcome: "failed",
      error: { kind: "tool-failed", detail: fault },
    });
  });
});

describe("createRejectedCallFailure", () => {
  it("is runner-invalid-output naming the message of a thrown Error", () => {
    const thrown = new Error("boom");

    const failure = createRejectedCallFailure({ thrown });

    expect(failure).toEqual({
      outcome: "failed",
      error: {
        kind: "runner-invalid-output",
        detail: { kind: "call-threw", detail: "boom" },
      },
    });
  });

  it("is runner-invalid-output naming the text of a thrown value that is not an Error", () => {
    const thrown = 7;

    const failure = createRejectedCallFailure({ thrown });

    expect(failure).toEqual({
      outcome: "failed",
      error: {
        kind: "runner-invalid-output",
        detail: { kind: "call-threw", detail: "7" },
      },
    });
  });
});

describe("mapFailureToFailures", () => {
  it("gives a failure as a list of that one failure", () => {
    const failed = {
      outcome: "failed",
      error: { kind: "tool-failed", detail: { kind: "unconverted", text: "crashed" } },
    } as const;

    const mapped = mapFailureToFailures(failed);

    expect(mapped).toEqual({
      outcome: "failed",
      error: [{ kind: "tool-failed", detail: { kind: "unconverted", text: "crashed" } }],
    });
  });

  it("gives a value through unchanged", () => {
    const read = { outcome: "ok", value: "read" } as const;

    const mapped = mapFailureToFailures(read);

    expect(mapped).toEqual({ outcome: "ok", value: "read" });
  });
});
