import { describe, expect, it } from "vitest";

import { mapConventionReadersToSettingsOutcome } from "./convention-readers.ts";

describe("mapConventionReadersToSettingsOutcome", () => {
  it("notes each declared convention no check reads, leaving out the test files and the fixture folders, which the run reads", () => {
    const declared = ["generated", "layers", "contexts", "testFiles", "fixtures"] as const;

    const notes = mapConventionReadersToSettingsOutcome({ declared, readers: [] });

    expect(notes).toEqual({
      outcome: "ok",
      value: [
        { kind: "declared-not-read", key: "generated" },
        { kind: "declared-not-read", key: "layers" },
        { kind: "declared-not-read", key: "contexts" },
      ],
    });
  });

  it("notes no convention a selected check reads", () => {
    const readers = [
      { address: "inner-layer-imports-outer#layer-order", conventions: ["layers"] },
    ] as const;

    const notes = mapConventionReadersToSettingsOutcome({ declared: ["layers"], readers });

    expect(notes).toEqual({ outcome: "ok", value: [] });
  });

  it("refuses a check that reads layers when none are declared", () => {
    const readers = [
      { address: "loop-keyword#loops", conventions: [] },
      { address: "inner-layer-imports-outer#layer-order", conventions: ["layers"] },
    ] as const;

    const notes = mapConventionReadersToSettingsOutcome({ declared: [], readers });

    expect(notes).toEqual({
      outcome: "failed",
      error: {
        kind: "convention-undeclared",
        address: "inner-layer-imports-outer#layer-order",
        key: "layers",
      },
    });
  });

  it("refuses a check that reads contexts when none are declared", () => {
    const readers = [
      {
        address: "context-imports-against-its-direction#context-directions",
        conventions: ["contexts"],
      },
    ] as const;

    const notes = mapConventionReadersToSettingsOutcome({ declared: ["layers"], readers });

    expect(notes).toEqual({
      outcome: "failed",
      error: {
        kind: "convention-undeclared",
        address: "context-imports-against-its-direction#context-directions",
        key: "contexts",
      },
    });
  });

  it("does not refuse a check that reads the generated files or the test files when neither is declared", () => {
    const readers = [
      { address: "shorthand-name#identifier-names", conventions: ["generated", "testFiles"] },
    ] as const;

    const notes = mapConventionReadersToSettingsOutcome({ declared: [], readers });

    expect(notes).toEqual({ outcome: "ok", value: [] });
  });
});
