import { describe, expect, it } from "vitest";

import { mapTemporaryDirectoryFailureToText } from "./temporary-directory-failure-text.ts";

describe("mapTemporaryDirectoryFailureToText", () => {
  it.each([
    {
      failure: { kind: "path-not-absolute", path: "relative/hone-a1" },
      words: /\brelative\/hone-a1\b/u,
    },
    {
      failure: {
        kind: "unremoved",
        path: "/tmp/hone-a1",
        detail: { kind: "parser-text", parser: "node", text: "EBUSY: resource busy" },
      },
      words: /\/tmp\/hone-a1\b.*EBUSY: resource busy$/u,
    },
    {
      failure: { kind: "parser-text", parser: "node", text: "EACCES: permission denied" },
      words: /^EACCES: permission denied$/u,
    },
  ] as const)("gives the words a $failure.kind failure carries", ({ failure, words }) => {
    const text = mapTemporaryDirectoryFailureToText({ failure });

    expect(text).toMatch(words);
  });

  it("gives words for a temporary directory inside the repository", () => {
    const failure = { kind: "inside-repository" } as const;

    const text = mapTemporaryDirectoryFailureToText({ failure });

    expect(text).not.toBe("");
  });
});
