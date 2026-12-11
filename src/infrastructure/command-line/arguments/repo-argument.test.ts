import { describe, expect, it } from "vitest";

import { repoArgumentOf } from "./repo-argument.ts";

describe("repoArgumentOf", () => {
  it.each([
    {
      name: "the word after --repo, whatever else the command line holds",
      words: [
        "--base-revision",
        "origin/main",
        "--repo",
        "/work/shop",
        "--report-output",
        "counts",
      ],
      repo: "/work/shop",
    },
    {
      name: "the current folder when the command line holds no --repo",
      words: ["--base-revision", "origin/main"],
      repo: ".",
    },
    {
      name: "nothing when the command line asks for help and holds no --repo",
      words: ["--help"],
      repo: undefined,
    },
    { name: "nothing when --repo is the last word", words: ["--repo"], repo: undefined },
  ])("gives $name", ({ words, repo }) => {
    const given = repoArgumentOf({ arguments: words });

    expect(given).toBe(repo);
  });
});
