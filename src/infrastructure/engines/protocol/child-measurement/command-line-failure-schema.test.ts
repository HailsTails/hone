import { assert, describe, expect, it } from "vitest";

import { commandLineFailureSchema } from "./command-line-failure-schema.ts";

describe("commandLineFailureSchema", () => {
  it.each([
    { kind: "arguments-invalid", problem: { kind: "command-unknown", given: "lint" } },
    {
      kind: "install-root-unresolvable",
      url: "file:///hone/src/hone.ts",
      cause: { kind: "root-not-absolute", foldersAbove: 2 },
    },
    {
      kind: "not-ready-yet",
      what: { thing: "command", command: "prune-debt" },
      settingsFile: "config/hone.config.json",
    },
    { kind: "unexpected-error", detail: "the measurement child stopped" },
  ])("reads a command line failure of kind $kind back whole", (failure) => {
    const parsed = commandLineFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses a not-ready-yet that names something other than a command", () => {
    const parsed = commandLineFailureSchema.safeParse({
      kind: "not-ready-yet",
      what: { thing: "check", command: "prune-debt" },
      settingsFile: "hone.config.json",
    });
    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert(issue !== undefined);

    expect(issue.path).toEqual(["what", "thing"]);
  });

  it("refuses a kind no command line failure has", () => {
    const parsed = commandLineFailureSchema.safeParse({ kind: "git-failed", detail: "b" });
    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert(issue !== undefined);

    expect(issue.path).toEqual(["kind"]);
  });
});
