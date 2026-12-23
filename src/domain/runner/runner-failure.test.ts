import { describe, expect, it } from "vitest";

import {
  createToolFailure,
  mapFailureToFailures,
  rejectedCall,
  createInvalidOutputFailure,
} from "./runner-failure.ts";

describe("createInvalidOutputFailure", () => {
  it("is a failed runner-invalid-output carrying the detail it is given", () => {
    const detail = "x";

    const failure = createInvalidOutputFailure({ detail });

    expect(failure).toEqual({
      outcome: "failed",
      error: { kind: "runner-invalid-output", detail: { kind: "unconverted", text: "x" } },
    });
  });
});

describe("createToolFailure", () => {
  it("is a failed tool-failed carrying the detail it is given", () => {
    const detail = "x";

    const failure = createToolFailure({ detail });

    expect(failure).toEqual({
      outcome: "failed",
      error: { kind: "tool-failed", detail: { kind: "unconverted", text: "x" } },
    });
  });
});

describe("rejectedCall", () => {
  it("is runner-invalid-output naming the message of a thrown Error", () => {
    const thrown = new Error("boom");

    const failure = rejectedCall({ thrown });

    expect(failure).toEqual({
      outcome: "failed",
      error: {
        kind: "runner-invalid-output",
        detail: { kind: "unconverted", text: "the runner call threw or rejected: boom" },
      },
    });
  });

  it("is runner-invalid-output naming the text of a thrown value that is not an Error", () => {
    const thrown = 7;

    const failure = rejectedCall({ thrown });

    expect(failure).toEqual({
      outcome: "failed",
      error: {
        kind: "runner-invalid-output",
        detail: { kind: "unconverted", text: "the runner call threw or rejected: 7" },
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
