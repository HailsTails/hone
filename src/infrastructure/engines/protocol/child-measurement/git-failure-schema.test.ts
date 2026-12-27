import { describe, expect, it } from "vitest";

import { gitFailureSchema } from "./git-failure-schema.ts";

describe("gitFailureSchema", () => {
  it.each([
    { kind: "parser-text", parser: "git", text: "fatal: bad object" },
    {
      kind: "run-failed",
      failure: {
        kind: "policy-invalid",
        parserText: { kind: "parser-text", parser: "zod", text: "Too small" },
      },
    },
    {
      kind: "run-failed",
      failure: {
        kind: "launch-failed",
        parserText: { kind: "parser-text", parser: "node", text: "spawnSync git ENOENT" },
        stdout: "",
        stderr: "",
      },
    },
    {
      kind: "run-failed",
      failure: { kind: "terminated", signal: "SIGKILL", stdout: "", stderr: "fatal: stopped" },
    },
    { kind: "path-not-a-repo-path", path: "../outside.ts" },
    { kind: "commit-name-incomplete" },
    { kind: "rename-listing-incomplete" },
    { kind: "shallow-answer-unknown", answer: "perhaps" },
    { kind: "commit-name-refused", text: "not-a-commit" },
    { kind: "history-listing-incomplete" },
    { kind: "change-before-commit" },
  ])("reads back git's failure with the fault $kind", (fault) => {
    const failure = { kind: "git-failed", command: "git diff", fault };

    const parsed = gitFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });
});
