import { describe, expect, it } from "vitest";

import { argumentsInvalid } from "./argument-problem.ts";

describe("argumentsInvalid", () => {
  it("carries the problem in an arguments-invalid load failure", () => {
    const problem = { kind: "command-unknown", given: "lint" } as const;

    const invalid = argumentsInvalid({ problem });

    expect(invalid).toEqual({
      outcome: "failed",
      error: { kind: "arguments-invalid", problem: { kind: "command-unknown", given: "lint" } },
    });
  });
});
