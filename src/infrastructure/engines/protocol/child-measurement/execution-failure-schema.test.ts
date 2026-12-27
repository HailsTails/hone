import { describe, expect, it } from "vitest";

import { executionFailureSchema } from "./execution-failure-schema.ts";

describe("executionFailureSchema", () => {
  it.each([
    {
      kind: "policy-invalid",
      parserText: { kind: "parser-text", parser: "zod", text: "Too small" },
    },
    {
      kind: "launch-failed",
      parserText: { kind: "parser-text", parser: "node", text: "spawn ENOENT" },
      stdout: "half a line",
      stderr: "",
    },
    { kind: "timed-out", stdout: "", stderr: "still going" },
    { kind: "output-limit-exceeded", stdout: "a long line", stderr: "" },
    { kind: "terminated", signal: "SIGKILL", stdout: "", stderr: "stopped" },
    { kind: "exit-unreported", stdout: "", stderr: "gone" },
    { kind: "reply-unread", stdout: "no reply", stderr: "" },
    {
      kind: "host-failed",
      parserText: { kind: "parser-text", parser: "node", text: "EMFILE" },
      stdout: "",
      stderr: "too many files",
    },
  ])("reads a run's failure of $kind back with its data", (failure) => {
    const parsed = executionFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });
});
