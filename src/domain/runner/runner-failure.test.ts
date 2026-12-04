import { describe, expect, it } from "vitest";

import { createToolFailure, rejectedCall, runnerInvalidOutput } from "./runner-failure.ts";

describe("runnerInvalidOutput", () => {
  it("is a failed runner-invalid-output carrying the detail it is given", () => {
    const detail = "x";

    const failure = runnerInvalidOutput({ detail });

    expect(failure).toEqual({
      outcome: "failed",
      error: { kind: "runner-invalid-output", detail: "x" },
    });
  });
});

describe("createToolFailure", () => {
  it("is a failed tool-failed carrying the detail it is given", () => {
    const detail = "x";

    const failure = createToolFailure({ detail });

    expect(failure).toEqual({ outcome: "failed", error: { kind: "tool-failed", detail: "x" } });
  });
});

describe("rejectedCall", () => {
  it("is runner-invalid-output naming the message of a thrown Error", () => {
    const thrown = new Error("boom");

    const failure = rejectedCall({ thrown });

    expect(failure).toEqual({
      outcome: "failed",
      error: { kind: "runner-invalid-output", detail: "the runner call threw or rejected: boom" },
    });
  });

  it("is runner-invalid-output naming the text of a thrown value that is not an Error", () => {
    const thrown = 7;

    const failure = rejectedCall({ thrown });

    expect(failure).toEqual({
      outcome: "failed",
      error: { kind: "runner-invalid-output", detail: "the runner call threw or rejected: 7" },
    });
  });
});
