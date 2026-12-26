import { assert, describe, expect, it } from "vitest";

import { projectionFailureSchema } from "./projection-failure-schema.ts";

describe("projectionFailureSchema", () => {
  it.each([
    { kind: "file-unremovable", file: "hone.eslint.mjs", detail: "EACCES" },
    {
      kind: "projection-stale",
      problem: {
        scope: "projection",
        engine: { name: "eslint" },
        state: "out-of-date",
        file: "hone.eslint.mjs",
      },
      projectCommand: "hone project",
    },
    {
      kind: "projection-stale",
      problem: {
        kind: "engine-not-run",
        engine: { name: "eslint" },
        projection: "missing",
        file: "hone.eslint.mjs",
      },
      projectCommand: "hone project",
    },
  ])("reads a projection failure of kind $kind back whole", (failure) => {
    const parsed = projectionFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses a file that is not a repository path", () => {
    const parsed = projectionFailureSchema.safeParse({
      kind: "file-unremovable",
      file: "/hone.eslint.mjs",
      detail: "EACCES",
    });
    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert(issue !== undefined);

    expect(issue.path).toEqual(["file"]);
  });

  it("refuses a kind no projection failure has", () => {
    const parsed = projectionFailureSchema.safeParse({ kind: "git-failed", detail: "b" });
    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert(issue !== undefined);

    expect(issue.path).toEqual(["kind"]);
  });
});
