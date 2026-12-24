import { describe, expect, it } from "vitest";

import { SKIPPED_BARE_NAMES, SUITE_ROOTS, TEST_CASE_ROOTS } from "./test-names.ts";

describe("test-names", () => {
  it("takes each test name's focused and skipped forms as roots of a test", () => {
    const roots = [...TEST_CASE_ROOTS];

    expect(roots).toEqual(["it", "fit", "xit", "test", "ftest", "xtest"]);
  });

  it("takes each suite name's focused and skipped forms as roots of a suite", () => {
    const roots = [...SUITE_ROOTS];

    expect(roots).toEqual(["describe", "fdescribe", "xdescribe", "suite", "fsuite", "xsuite"]);
  });

  it("names the skipped form of every test and suite name as a bare skip", () => {
    const names = [...SKIPPED_BARE_NAMES];

    expect(names).toEqual(["xit", "xtest", "xdescribe", "xsuite"]);
  });
});
