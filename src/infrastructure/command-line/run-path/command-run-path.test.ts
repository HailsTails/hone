import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { FilePresence } from "../../../domain/repository/file-presence.ts";
import { createPathPort } from "../../node/path-port.ts";
import { commandRunPathOf } from "./command-run-path.ts";

const POSIX = createPathPort({ flavour: "posix", workingDirectory: () => "/work" });

const UNRESOLVABLE: PathPort = {
  ...POSIX,
  resolve: ({ path }) => ({
    outcome: "failed",
    error: { kind: "working-directory-unusable", path },
  }),
};

const commandWith = (request: {
  readonly arguments: readonly string[];
  readonly path: PathPort;
  readonly versionOne: FilePresence;
  readonly versionTwo: FilePresence;
}) => ({
  process: {
    arguments: request.arguments,
    writeOut: vi.fn(),
    writeError: vi.fn(),
    exitWith: vi.fn(),
  },
  path: request.path,
  fileText: {
    exists: vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce(request.versionOne)
      .mockReturnValueOnce(request.versionTwo),
    read: vi.fn<FileTextPort["read"]>(),
    write: vi.fn<FileTextPort["write"]>(),
  },
});

describe("commandRunPathOf", () => {
  it("is the current folder when --repo is not given", () => {
    const command = commandWith({
      arguments: [],
      path: POSIX,
      versionOne: "absent",
      versionTwo: "present",
    });

    const located = commandRunPathOf({ command });

    expect(located).toEqual({
      kind: "repository",
      repoRoot: "/work",
      chosen: { outcome: "ok", value: "version-2" },
    });
  });

  it.each([
    { name: "ends with --repo and no folder", words: ["--repo"], path: POSIX },
    {
      name: "has --repo resolve to no absolute path",
      words: ["--repo", "src"],
      path: UNRESOLVABLE,
    },
  ])("is no repository when the command line $name", ({ words, path }) => {
    const command = commandWith({
      arguments: words,
      path,
      versionOne: "absent",
      versionTwo: "absent",
    });

    const located = commandRunPathOf({ command });

    expect(located).toEqual({ kind: "no-repository" });
  });

  it.each([
    {
      holding: "disciplines.json",
      versionOne: "present",
      versionTwo: "absent",
      chosen: "version-1",
    },
    {
      holding: "hone.config.json",
      versionOne: "absent",
      versionTwo: "present",
      chosen: "version-2",
    },
    { holding: "neither", versionOne: "absent", versionTwo: "absent", chosen: "no-settings" },
  ] as const)(
    "is the run path the folder holding $holding takes, for the resolved repository",
    ({ versionOne, versionTwo, chosen }) => {
      const command = commandWith({
        arguments: ["--repo", "/repo"],
        path: POSIX,
        versionOne,
        versionTwo,
      });

      const located = commandRunPathOf({ command });

      expect(located).toEqual({
        kind: "repository",
        repoRoot: "/repo",
        chosen: { outcome: "ok", value: chosen },
      });
    },
  );

  it("carries the settings-in-both-versions failure for a folder holding both", () => {
    const command = commandWith({
      arguments: ["--repo", "/repo"],
      path: POSIX,
      versionOne: "present",
      versionTwo: "present",
    });

    const located = commandRunPathOf({ command });

    expect(located).toEqual({
      kind: "repository",
      repoRoot: "/repo",
      chosen: {
        outcome: "failed",
        error: {
          context: "settings",
          failure: { kind: "settings-in-both-versions", repo: "/repo" },
        },
      },
    });
  });
});
