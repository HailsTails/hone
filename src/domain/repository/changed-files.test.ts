import { describe, expect, it } from "vitest";

import { CHANGED_FILES_WITHOUT_BASE } from "./changed-files.ts";

describe("CHANGED_FILES_WITHOUT_BASE", () => {
  it("leaves the changed files unmeasured, naming no base revision as given", () => {
    const expected = { measured: "no", base: { state: "not-given" } };

    const changed = CHANGED_FILES_WITHOUT_BASE;

    expect(changed).toEqual(expected);
  });
});
