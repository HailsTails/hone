import { describe, expect, it } from "vitest";

import { mapExecutionFailureToText } from "./execution-failure-text.ts";

describe("mapExecutionFailureToText", () => {
  it.each([
    {
      failure: {
        kind: "policy-invalid",
        parserText: { kind: "parser-text", parser: "zod", text: "Too small at executable" },
      },
      words: /^Too small at executable$/u,
    },
    {
      failure: {
        kind: "launch-failed",
        parserText: { kind: "parser-text", parser: "node", text: "spawnSync git ENOENT" },
        stdout: "",
        stderr: "",
      },
      words: /^spawnSync git ENOENT$/u,
    },
    {
      failure: {
        kind: "host-failed",
        parserText: { kind: "parser-text", parser: "node", text: "host failure" },
        stdout: "",
        stderr: "",
      },
      words: /^host failure$/u,
    },
    {
      failure: { kind: "terminated", signal: "SIGKILL", stdout: "", stderr: "" },
      words: /\bSIGKILL$/u,
    },
  ] as const)("gives the words a $failure.kind failure carries", ({ failure, words }) => {
    const text = mapExecutionFailureToText({ failure });

    expect(text).toMatch(words);
  });

  it.each([
    {
      kind: "launch-failed",
      parserText: { kind: "parser-text", parser: "node", text: "spawnSync git ENOENT" },
      stdout: "",
      stderr: "  fatal: x\n",
    },
    { kind: "timed-out", stdout: "partial output", stderr: "  fatal: x\n" },
    { kind: "output-limit-exceeded", stdout: "full", stderr: "  fatal: x\n" },
    { kind: "terminated", signal: "SIGKILL", stdout: "", stderr: "  fatal: x\n" },
    { kind: "exit-unreported", stdout: "", stderr: "  fatal: x\n" },
    { kind: "reply-unread", stdout: "", stderr: "  fatal: x\n" },
    {
      kind: "host-failed",
      parserText: { kind: "parser-text", parser: "node", text: "host failure" },
      stdout: "",
      stderr: "  fatal: x\n",
    },
  ] as const)(
    "gives what the process wrote to stderr on a line after a $kind failure",
    (failure) => {
      const text = mapExecutionFailureToText({ failure });

      expect(text).toMatch(/\nfatal: x$/u);
    },
  );

  it("adds no line when the process wrote nothing to stderr", () => {
    const failure = { kind: "output-limit-exceeded", stdout: "full", stderr: " \n" } as const;

    const text = mapExecutionFailureToText({ failure });

    expect(text).not.toMatch(/\n/u);
  });
});
