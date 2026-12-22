import { describe, expect, it } from "vitest";

import { createGitFailedAvailability } from "./git-failed-availability.ts";

describe("createGitFailedAvailability", () => {
  it("carries git's failure whole beside the revision", () => {
    const availability = createGitFailedAvailability({
      revision: "HEAD",
      failure: {
        kind: "git-failed",
        command: "git ls-tree",
        fault: { kind: "parser-text", parser: "git", text: "fatal: bad object\nhint: fetch it" },
      },
    });

    expect(availability).toEqual({
      state: "git-failed",
      revision: "HEAD",
      failure: {
        kind: "git-failed",
        command: "git ls-tree",
        fault: { kind: "parser-text", parser: "git", text: "fatal: bad object\nhint: fetch it" },
      },
    });
  });
});
