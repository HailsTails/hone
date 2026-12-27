import { describe, expect, it } from "vitest";

import { mapSourceOutcomeToRunOutcome } from "./run-load-outcome.ts";

describe("mapSourceOutcomeToRunOutcome", () => {
  it("hands on a value that was read", () => {
    const outcome = { outcome: "ok", value: "read" } as const;

    const run = mapSourceOutcomeToRunOutcome({ outcome });

    expect(run).toEqual({ outcome: "ok", value: "read" });
  });

  it("names the context a failure came from", () => {
    const outcome = {
      outcome: "failed",
      error: {
        kind: "catalogue-not-read",
        path: "node_modules/@hailstails/hone/rules/typescript/symptoms.json",
        reason: { reason: "absent" },
      },
    } as const;

    const run = mapSourceOutcomeToRunOutcome({ outcome });

    expect(run).toEqual({
      outcome: "failed",
      error: {
        context: "catalogue",
        failure: {
          kind: "catalogue-not-read",
          path: "node_modules/@hailstails/hone/rules/typescript/symptoms.json",
          reason: { reason: "absent" },
        },
      },
    });
  });
});
