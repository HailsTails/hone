import { describe, expect, it } from "vitest";

import { createPackageFailure, createProblemsFailure } from "./package-failure.ts";

describe("createPackageFailure", () => {
  it("fails with the label and the detail", () => {
    const failure = createPackageFailure({ label: "bundle", detail: 'Could not resolve "x"' });

    expect(failure).toEqual({ outcome: "failed", error: 'FAIL: bundle: Could not resolve "x"' });
  });
});

describe("createProblemsFailure", () => {
  it("passes when there are no problems", () => {
    const checked = createProblemsFailure({ label: "dead links", problems: [] });

    expect(checked).toEqual({ outcome: "ok", value: null });
  });

  it("fails with every problem joined under the label", () => {
    const checked = createProblemsFailure({
      label: "dead links",
      problems: ["README.md links to a", "README.md links to b"],
    });

    expect(checked).toEqual({
      outcome: "failed",
      error: "FAIL: dead links: README.md links to a; README.md links to b",
    });
  });
});
