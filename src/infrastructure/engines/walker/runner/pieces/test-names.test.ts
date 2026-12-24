import { describe, expect, it } from "vitest";

import * as sharedNames from "../../../protocol/plugin-rules/test-names.ts";
import * as testNames from "./test-names.ts";

describe("test-names, the shared test function names as walker pieces import them", () => {
  it.each([
    "CONDITIONAL_AND_TODO_MEMBERS",
    "FOCUSED_MEMBERS",
    "SKIPPED_BARE_NAMES",
    "SKIPPED_MEMBERS",
    "SUITE_NAMES",
    "SUITE_ROOTS",
    "TEST_CASE_ROOTS",
  ] as const)("offers pieces the shared %s the test-modifier rules read", (name) => {
    const offered = testNames[name];

    expect(offered).toBe(sharedNames[name]);
  });
});
