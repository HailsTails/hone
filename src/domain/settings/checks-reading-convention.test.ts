import { describe, expect, it } from "vitest";

import { createConventionReaders } from "./checks-reading-convention.ts";

describe("createConventionReaders", () => {
  it("names the checks that list the convention, and no check that lists another or none", () => {
    const checks = [
      { address: "prose-in-code#comment-prose", conventions: ["layers", "generated"] },
      { address: "edit-inside-vendored-code#vendored-changes", conventions: ["vendored"] },
      { address: "loop-keyword#loop-statement" },
    ] as const;

    const readers = createConventionReaders({ checks, convention: "generated" });

    expect(readers).toEqual(new Set(["prose-in-code#comment-prose"]));
  });
});
