import { describe, expect, it } from "vitest";

import { readCheckUnderTest, createRepoPath, runCheckConformance } from "./testing.ts";

describe("testing.ts, the conformance API wired over the default ports", () => {
  it("runs the shipped Walker check against its conformance cases", async () => {
    const conformance = await runCheckConformance({
      ruleSet: "hone",
      check: "date-used-directly#clock-sources",
      engine: "walker",
    });

    expect(conformance).toEqual({ outcome: "ok", value: [] });
  });

  it("runs the shipped name-ending check with the name endings of Hone's vocabulary", async () => {
    const conformance = await runCheckConformance({
      ruleSet: "hone",
      check: "name-off-the-vocabulary#name-ending",
      engine: "eslint",
    });

    expect(conformance).toEqual({ outcome: "ok", value: [] });
  });

  it("accepts a repository path and refuses an absolute one", () => {
    const repoPath = createRepoPath({ file: "src/a.ts" });
    const absolutePath = createRepoPath({ file: "/abs/a.ts" });

    expect([repoPath, absolutePath]).toEqual([
      { outcome: "ok", value: "src/a.ts" },
      { outcome: "failed", error: { kind: "file-invalid", detail: "/abs/a.ts" } },
    ]);
  });

  it("refuses a team rule set named as Hone's own before reading its root", () => {
    const check = readCheckUnderTest({
      ruleSet: { name: "hone", root: "tools/acme" },
      check: "scratch-file#scratch-files",
      engine: "walker",
    });

    expect(check).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-set-invalid",
        detail:
          "hone is not a team rule set name: use lower-case letters, digits and hyphens, and not hone",
      },
    });
  });
});
