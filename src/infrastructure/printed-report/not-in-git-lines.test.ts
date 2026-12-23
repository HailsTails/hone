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

  it("prints a name Hone can't hold as a path escaped, so a control character shows", () => {
    const line = mapFileNotInGitToLine({ notInGit: { kind: "unheld", name: "Icon\r" } });

    expect(line).toBe(`"Icon\\r", a name Hone can't hold as a repository path`);
  });

  it("prints a byte of a name that was not UTF-8 as \\x and its hex", () => {
    const line = mapFileNotInGitToLine({ notInGit: { kind: "unheld", name: "src/z\uDCFF.ts" } });

    expect(line).toBe(`"src/z\\xff.ts", a name Hone can't hold as a repository path`);
  });

  it("names the command and git's own words when git could not list the files", () => {
    const failure = {
      kind: "git-failed",
      command: "git ls-files --others",
      fault: { kind: "parser-text", parser: "git", text: "no buffer" },
    } as const;

    const line = mapFileNotInGitToLine({ notInGit: { kind: "unlisted", failure } });

    expect(line).toEqual(expect.stringMatching(/git ls-files --others: no buffer$/u));
  });
});
