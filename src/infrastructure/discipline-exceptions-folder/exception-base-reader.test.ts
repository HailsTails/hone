import { assert, describe, expect, it, vi } from "vitest";

import type { GitPort, GitTreePort } from "../../application/ports/git-port.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import { createCommit } from "../../domain/repository/commit.ts";
import { repoPathOf } from "../../domain/repository/repo-path-of.ts";
import { createExceptionBaseReader } from "./exception-base-reader.ts";

describe("createExceptionBaseReader", () => {
  it("reads the records of a base holding the single file, asking git for no other file", () => {
    const singleText = `{
  "version": 1,
  "exceptions": [
    {
      "kind": "file-carve-out",
      "clause": "CD-19#import-boundaries",
      "file": "src/a.ts",
      "reason": "held by the adapter"
    },
    {
      "kind": "authorised-location",
      "clause": "CD-19#import-boundaries",
      "file": "src/c.ts",
      "reason": "the one wrapping site"
    }
  ]
}
`;
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");

    const textInBase = vi.fn<GitPort["textInBase"]>().mockReturnValue({
      outcome: "ok",
      value: { presence: "present-in-base", text: singleText },
    });
    const pathsAt = vi.fn<GitTreePort["pathsAt"]>().mockReturnValue({
      outcome: "ok",
      value: [repoPathOf("src/a.ts"), repoPathOf("discipline-exceptions.json")],
    });
    const createReader = createExceptionBaseReader({ git: { textInBase }, gitTree: { pathsAt } });
    const reader = createReader({ repoRoot: repoRoot.value });

    const read = reader.readAt({ commit: commit.value });

    expect({ read, tree: pathsAt.mock.calls, texts: textInBase.mock.calls }).toEqual({
      read: {
        outcome: "ok",
        value: [
          {
            kind: "file-carve-out",
            clause: "CD-19#import-boundaries",
            file: "src/a.ts",
            reason: "held by the adapter",
          },
          {
            kind: "authorised-location",
            clause: "CD-19#import-boundaries",
            file: "src/c.ts",
            reason: "the one wrapping site",
          },
        ],
      },
      tree: [[{ repoRoot: "/repo", commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e" }]],
      texts: [
        [
          {
            repoRoot: "/repo",
            commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
            file: "discipline-exceptions.json",
          },
        ],
      ],
    });
  });

  it("reads the rule files of a base holding the split layout", () => {
    const carveOutsText = `{
  "version": 1,
  "exceptions": [
    {
      "kind": "file-carve-out",
      "clause": "CD-19#import-boundaries",
      "file": "src/a.ts",
      "reason": "held by the adapter"
    }
  ]
}
`;
    const locationsText = `{
  "version": 1,
  "exceptions": [
    {
      "kind": "authorised-location",
      "clause": "CD-19#import-boundaries",
      "file": "src/c.ts",
      "reason": "the one wrapping site"
    }
  ]
}
`;
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");

    const textInBase = vi
      .fn<GitPort["textInBase"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: { presence: "present-in-base", text: locationsText },
      })
      .mockReturnValueOnce({
        outcome: "ok",
        value: { presence: "present-in-base", text: carveOutsText },
      });
    const pathsAt = vi.fn<GitTreePort["pathsAt"]>().mockReturnValue({
      outcome: "ok",
      value: [
        repoPathOf("discipline-exceptions/file-carve-outs/cd-19.json"),
        repoPathOf("discipline-exceptions/authorised-locations/cd-19.json"),
      ],
    });
    const createReader = createExceptionBaseReader({ git: { textInBase }, gitTree: { pathsAt } });
    const reader = createReader({ repoRoot: repoRoot.value });

    const read = reader.readAt({ commit: commit.value });

    expect(read).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "authorised-location",
          clause: "CD-19#import-boundaries",
          file: "src/c.ts",
          reason: "the one wrapping site",
        },
        {
          kind: "file-carve-out",
          clause: "CD-19#import-boundaries",
          file: "src/a.ts",
          reason: "held by the adapter",
        },
      ],
    });
  });

  it("asks git for the rule files of a base holding the split layout in path order", () => {
    const carveOutsText = `{
  "version": 1,
  "exceptions": [
    {
      "kind": "file-carve-out",
      "clause": "CD-19#import-boundaries",
      "file": "src/a.ts",
      "reason": "held by the adapter"
    }
  ]
}
`;
    const locationsText = `{
  "version": 1,
  "exceptions": [
    {
      "kind": "authorised-location",
      "clause": "CD-19#import-boundaries",
      "file": "src/c.ts",
      "reason": "the one wrapping site"
    }
  ]
}
`;
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");

    const textInBase = vi
      .fn<GitPort["textInBase"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: { presence: "present-in-base", text: locationsText },
      })
      .mockReturnValueOnce({
        outcome: "ok",
        value: { presence: "present-in-base", text: carveOutsText },
      });
    const pathsAt = vi.fn<GitTreePort["pathsAt"]>().mockReturnValue({
      outcome: "ok",
      value: [
        repoPathOf("discipline-exceptions/file-carve-outs/cd-19.json"),
        repoPathOf("discipline-exceptions/authorised-locations/cd-19.json"),
      ],
    });
    const createReader = createExceptionBaseReader({ git: { textInBase }, gitTree: { pathsAt } });
    const reader = createReader({ repoRoot: repoRoot.value });

    reader.readAt({ commit: commit.value });

    expect(textInBase.mock.calls).toEqual([
      [
        {
          repoRoot: "/repo",
          commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
          file: "discipline-exceptions/authorised-locations/cd-19.json",
        },
      ],
      [
        {
          repoRoot: "/repo",
          commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
          file: "discipline-exceptions/file-carve-outs/cd-19.json",
        },
      ],
    ]);
  });

  it("reads no records, asking git for no file's text, from a base that holds neither layout", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");

    const textInBase = vi.fn<GitPort["textInBase"]>();
    const pathsAt = vi
      .fn<GitTreePort["pathsAt"]>()
      .mockReturnValue({ outcome: "ok", value: [repoPathOf("src/a.ts")] });
    const createReader = createExceptionBaseReader({ git: { textInBase }, gitTree: { pathsAt } });
    const reader = createReader({ repoRoot: repoRoot.value });

    const read = reader.readAt({ commit: commit.value });

    expect({ read, texts: textInBase.mock.calls }).toEqual({
      read: { outcome: "ok", value: [] },
      texts: [],
    });
  });

  it("fails with git's failure when git cannot list the base", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");

    const createReader = createExceptionBaseReader({
      git: { textInBase: vi.fn<GitPort["textInBase"]>() },
      gitTree: {
        pathsAt: vi.fn<GitTreePort["pathsAt"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "git-failed", command: "git ls-tree", detail: "fatal: bad object" },
        }),
      },
    });
    const reader = createReader({ repoRoot: repoRoot.value });

    const read = reader.readAt({ commit: commit.value });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "git-failed", command: "git ls-tree", detail: "fatal: bad object" },
    });
  });
});
