import { describe, expect, it } from "vitest";

import type { GitFault } from "../../domain/repository/git-fault.ts";
import {
  mapGitFaultToReason,
  mapGitFaultToReasonText,
  mapGitFaultToText,
} from "./git-fault-text.ts";

const GIT_WORDS: GitFault = {
  kind: "parser-text",
  parser: "git",
  text: "\n  fatal: bad object main  \nhint: fetch it",
};

describe("mapGitFaultToText", () => {
  it("gives git's own words whole", () => {
    const text = mapGitFaultToText({ fault: GIT_WORDS });

    expect(text).toBe("\n  fatal: bad object main  \nhint: fetch it");
  });

  it("names the signal that ended git, then what git wrote before it ended", () => {
    const text = mapGitFaultToText({
      fault: {
        kind: "run-failed",
        failure: { kind: "terminated", signal: "SIGKILL", stdout: "", stderr: "fatal: index.lock" },
      },
    });

    expect(text).toMatch(/\bSIGKILL\b[\s\S]*fatal: index\.lock/u);
  });

  it("names the listed path that no repository path can hold", () => {
    const text = mapGitFaultToText({
      fault: { kind: "path-not-a-repo-path", path: "../outside.ts" },
    });

    expect(text).toContain("../outside.ts");
  });
});

describe("mapGitFaultToText for a refused answer", () => {
  it.each<{ readonly fault: GitFault; readonly told: string }>([
    { fault: { kind: "shallow-answer-unknown", answer: "perhaps" }, told: "perhaps" },
    { fault: { kind: "commit-name-refused", text: "not-a-commit" }, told: "not-a-commit" },
  ])("names what git answered in $fault.kind", ({ fault, told }) => {
    const text = mapGitFaultToText({ fault });

    expect(text).toContain(told);
  });
});

describe("mapGitFaultToReason", () => {
  it("gives the first line git wrote as git's words", () => {
    const reason = mapGitFaultToReason({ fault: GIT_WORDS });

    expect(reason).toEqual({ words: "git", line: "fatal: bad object main" });
  });

  it("gives an empty line when git wrote nothing", () => {
    const reason = mapGitFaultToReason({
      fault: { kind: "parser-text", parser: "git", text: "" },
    });

    expect(reason).toEqual({ words: "git", line: "" });
  });

  it.each<{ readonly fault: GitFault }>([
    {
      fault: {
        kind: "run-failed",
        failure: { kind: "timed-out", stdout: "", stderr: "fatal: index.lock" },
      },
    },
    { fault: { kind: "path-not-a-repo-path", path: "../outside.ts" } },
    { fault: { kind: "commit-name-incomplete" } },
    { fault: { kind: "rename-listing-incomplete" } },
    { fault: { kind: "shallow-answer-unknown", answer: "perhaps" } },
    { fault: { kind: "commit-name-refused", text: "not-a-commit" } },
    { fault: { kind: "history-listing-incomplete" } },
    { fault: { kind: "change-before-commit" } },
  ])("gives $fault.kind as a cause, not as git's words", ({ fault }) => {
    const reason = mapGitFaultToReason({ fault });

    expect(reason.words).toBe("cause");
  });
});

describe("mapGitFaultToReasonText", () => {
  it("quotes the line of the reason", () => {
    const text = mapGitFaultToReasonText({ fault: GIT_WORDS });

    expect(text).toContain('"fatal: bad object main"');
  });
});
