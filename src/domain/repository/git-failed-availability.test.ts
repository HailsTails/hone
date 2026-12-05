import { describe, expect, it } from "vitest";

import { createGitFailedAvailability } from "./git-failed-availability.ts";

describe("createGitFailedAvailability", () => {
  it("keeps the first line git wrote when git fails otherwise", () => {
    const availability = createGitFailedAvailability({
      revision: "HEAD",
      failure: {
        kind: "git-failed",
        command: "git ls-tree",
        detail:
          "\n  fatal: path 'pkg/discipline-exceptions.json' does not exist in 'HEAD'  \nhint: more\n",
      },
    });

    expect(availability).toEqual({
      state: "git-failed",
      revision: "HEAD",
      gitMessage: "fatal: path 'pkg/discipline-exceptions.json' does not exist in 'HEAD'",
    });
  });

  it("keeps an empty message when git wrote none", () => {
    const availability = createGitFailedAvailability({
      revision: "HEAD",
      failure: { kind: "git-failed", command: "git ls-tree", detail: "" },
    });

    expect(availability).toEqual({ state: "git-failed", revision: "HEAD", gitMessage: "" });
  });
});
