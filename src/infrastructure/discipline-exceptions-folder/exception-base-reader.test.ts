import { assert, describe, expect, it, vi } from "vitest";

import type { GitPort, GitTreePort } from "../../application/ports/git-port.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import { createCommit } from "../../domain/repository/commit.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { createExceptionBaseReader } from "./exception-base-reader.ts";

const SOURCE_A = "src/a.ts";
const DEFAULT_FILE = "discipline-exceptions.json";
const DEFAULT_FOLDER = "discipline-exceptions";
const DEFAULT_CARVE_OUTS = "discipline-exceptions/file-carve-outs/cd-19.json";
const DEFAULT_LOCATIONS = "discipline-exceptions/authorised-locations/cd-19.json";
const CONFIG_FILE = "config/exceptions.json";
const CONFIG_FOLDER = "config/exceptions";
const CONFIG_CARVE_OUTS = "config/exceptions/file-carve-outs/cd-19.json";
const CONFIG_LOCATIONS = "config/exceptions/authorised-locations/cd-19.json";

const CARVE_OUTS_TEXT = `{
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

const LOCATIONS_TEXT = `{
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

describe("createExceptionBaseReader", () => {
  it("reads the records of a base holding the single file it is handed, asking git for no other file", () => {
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
    const sourceA = createRepoPath(SOURCE_A);
    assert(sourceA.outcome === "ok");
    const defaultFile = createRepoPath(DEFAULT_FILE);
    assert(defaultFile.outcome === "ok");
    const configFile = createRepoPath(CONFIG_FILE);
    assert(configFile.outcome === "ok");
    const configFolder = createRepoPath(CONFIG_FOLDER);
    assert(configFolder.outcome === "ok");

    const textInBase = vi.fn<GitPort["textInBase"]>().mockReturnValue({
      outcome: "ok",
      value: { presence: "present-in-base", text: singleText },
    });
    const pathsAt = vi.fn<GitTreePort["pathsAt"]>().mockReturnValue({
      outcome: "ok",
      value: [sourceA.value, defaultFile.value, configFile.value],
    });
    const createReader = createExceptionBaseReader({
      git: { textInBase },
      gitTree: { pathsAt },
      exceptionsFile: configFile.value,
      exceptionsFolder: configFolder.value,
    });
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
            file: "config/exceptions.json",
          },
        ],
      ],
    });
  });

  it("reads the rule files of a base holding the split folder it is handed", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");
    const configCarveOuts = createRepoPath(CONFIG_CARVE_OUTS);
    assert(configCarveOuts.outcome === "ok");
    const defaultCarveOuts = createRepoPath(DEFAULT_CARVE_OUTS);
    assert(defaultCarveOuts.outcome === "ok");
    const configLocations = createRepoPath(CONFIG_LOCATIONS);
    assert(configLocations.outcome === "ok");
    const configFile = createRepoPath(CONFIG_FILE);
    assert(configFile.outcome === "ok");
    const configFolder = createRepoPath(CONFIG_FOLDER);
    assert(configFolder.outcome === "ok");

    const textInBase = vi
      .fn<GitPort["textInBase"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: { presence: "present-in-base", text: LOCATIONS_TEXT },
      })
      .mockReturnValueOnce({
        outcome: "ok",
        value: { presence: "present-in-base", text: CARVE_OUTS_TEXT },
      });
    const pathsAt = vi.fn<GitTreePort["pathsAt"]>().mockReturnValue({
      outcome: "ok",
      value: [configCarveOuts.value, defaultCarveOuts.value, configLocations.value],
    });
    const createReader = createExceptionBaseReader({
      git: { textInBase },
      gitTree: { pathsAt },
      exceptionsFile: configFile.value,
      exceptionsFolder: configFolder.value,
    });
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
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const commit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(commit.outcome === "ok");
    const defaultCarveOuts = createRepoPath(DEFAULT_CARVE_OUTS);
    assert(defaultCarveOuts.outcome === "ok");
    const defaultLocations = createRepoPath(DEFAULT_LOCATIONS);
    assert(defaultLocations.outcome === "ok");
    const defaultFile = createRepoPath(DEFAULT_FILE);
    assert(defaultFile.outcome === "ok");
    const defaultFolder = createRepoPath(DEFAULT_FOLDER);
    assert(defaultFolder.outcome === "ok");

    const textInBase = vi
      .fn<GitPort["textInBase"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: { presence: "present-in-base", text: LOCATIONS_TEXT },
      })
      .mockReturnValueOnce({
        outcome: "ok",
        value: { presence: "present-in-base", text: CARVE_OUTS_TEXT },
      });
    const pathsAt = vi.fn<GitTreePort["pathsAt"]>().mockReturnValue({
      outcome: "ok",
      value: [defaultCarveOuts.value, defaultLocations.value],
    });
    const createReader = createExceptionBaseReader({
      git: { textInBase },
      gitTree: { pathsAt },
      exceptionsFile: defaultFile.value,
      exceptionsFolder: defaultFolder.value,
    });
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
    const sourceA = createRepoPath(SOURCE_A);
    assert(sourceA.outcome === "ok");
    const defaultFile = createRepoPath(DEFAULT_FILE);
    assert(defaultFile.outcome === "ok");
    const defaultFolder = createRepoPath(DEFAULT_FOLDER);
    assert(defaultFolder.outcome === "ok");

    const textInBase = vi.fn<GitPort["textInBase"]>();
    const pathsAt = vi
      .fn<GitTreePort["pathsAt"]>()
      .mockReturnValue({ outcome: "ok", value: [sourceA.value] });
    const createReader = createExceptionBaseReader({
      git: { textInBase },
      gitTree: { pathsAt },
      exceptionsFile: defaultFile.value,
      exceptionsFolder: defaultFolder.value,
    });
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
    const defaultFile = createRepoPath(DEFAULT_FILE);
    assert(defaultFile.outcome === "ok");
    const defaultFolder = createRepoPath(DEFAULT_FOLDER);
    assert(defaultFolder.outcome === "ok");

    const createReader = createExceptionBaseReader({
      exceptionsFile: defaultFile.value,
      exceptionsFolder: defaultFolder.value,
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
