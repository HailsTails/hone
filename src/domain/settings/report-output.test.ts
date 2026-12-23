import { describe, expect, it } from "vitest";

import { reportOutputInEffect, reportOutputOfVersionOne } from "./report-output.ts";

describe("reportOutputOfVersionOne", () => {
  it.each([
    { output: "full", carried: "full" },
    { output: "failures-only", carried: "actionable" },
    { output: "counts", carried: "counts" },
    { output: "verdict-only", carried: "verdict-only" },
  ] as const)("carries version 1's $output as $carried", ({ output, carried }) => {
    const inEffect = reportOutputOfVersionOne({ output });

    expect(inEffect).toBe(carried);
  });
});

describe("reportOutputInEffect", () => {
  it("is the configured output when no output is requested for the run", () => {
    const inEffect = reportOutputInEffect({ requested: undefined, configured: "counts" });

    expect(inEffect).toBe("counts");
  });

  it.each([
    ["full", "verdict-only"],
    ["actionable", "full"],
    ["counts", "actionable"],
    ["verdict-only", "counts"],
    ["actionable-with-counts", "full"],
    ["full", "actionable-with-counts"],
  ] as const)("is the requested %s over the configured %s", (requested, configured) => {
    const inEffect = reportOutputInEffect({ requested, configured });

    expect(inEffect).toBe(requested);
  });

  it("is the configured actionable-with-counts when no output is requested for the run", () => {
    const inEffect = reportOutputInEffect({
      requested: undefined,
      configured: "actionable-with-counts",
    });

    expect(inEffect).toBe("actionable-with-counts");
  });

  it("is the requested output when it matches the configured one", () => {
    const inEffect = reportOutputInEffect({ requested: "actionable", configured: "actionable" });

    expect(inEffect).toBe("actionable");
  });
});
