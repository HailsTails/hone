import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { mapFileNotInGitToLine } from "./not-in-git-lines.ts";

describe("mapFileNotInGitToLine", () => {
  it("prints a file as its path alone", () => {
    const path = createRepoPath("src/new.ts");
    assert(path.outcome === "ok");

    const line = mapFileNotInGitToLine({ notInGit: { kind: "file", path: path.value } });

    expect(line).toBe("src/new.ts");
  });

  it("escapes a name that is not a repository path, so it stays on one line", () => {
    const line = mapFileNotInGitToLine({ notInGit: { kind: "no-repo-path", name: "Icon\r" } });

    expect(line).toEqual(expect.stringMatching(/^"Icon\\r": /u));
  });

  it("names the command and git's own words when git could not list the files", () => {
    const failure = {
      kind: "git-failed",
      command: "git ls-files --others",
      detail: "no buffer",
    } as const;

    const line = mapFileNotInGitToLine({ notInGit: { kind: "unlisted", failure } });

    expect(line).toEqual(expect.stringMatching(/git ls-files --others: no buffer$/u));
  });
});
