import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import type { FilePresence } from "../../../domain/repository/file-presence.ts";
import { createPathPort } from "../../node/path-port.ts";
import { runPathOf } from "./run-path.ts";

const REPO_ROOT = "/repo";

const POSIX = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

const VERSION_ONE_FILE = { path: "/repo/disciplines.json" };

const VERSION_TWO_FILE = { path: "/repo/hone.config.json" };

const readRunPath = (request: {
  readonly repoRoot: AbsolutePath;
  readonly versionOne: FilePresence;
  readonly versionTwo: FilePresence;
}) => {
  const exists = vi
    .fn<FileTextPort["exists"]>()
    .mockReturnValueOnce(request.versionOne)
    .mockReturnValueOnce(request.versionTwo);
  return {
    result: runPathOf({ fileText: { exists }, path: POSIX, repoRoot: request.repoRoot }),
    asked: exists.mock.calls,
  };
};

describe("runPathOf", () => {
  it("is the version 1 path for a folder that holds disciplines.json, having asked about disciplines.json then hone.config.json", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const runPath = readRunPath({
      repoRoot: repoRoot.value,
      versionOne: "present",
      versionTwo: "absent",
    });

    expect(runPath).toEqual({
      result: { outcome: "ok", value: "version-1" },
      asked: [[VERSION_ONE_FILE], [VERSION_TWO_FILE]],
    });
  });

  it("is the version 2 path for a folder that holds hone.config.json, having asked about disciplines.json then hone.config.json", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const runPath = readRunPath({
      repoRoot: repoRoot.value,
      versionOne: "absent",
      versionTwo: "present",
    });

    expect(runPath).toEqual({
      result: { outcome: "ok", value: "version-2" },
      asked: [[VERSION_ONE_FILE], [VERSION_TWO_FILE]],
    });
  });

  it("is no settings for a folder that holds neither, so every command reports the missing hone.config.json", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const runPath = readRunPath({
      repoRoot: repoRoot.value,
      versionOne: "absent",
      versionTwo: "absent",
    });

    expect(runPath).toEqual({
      result: { outcome: "ok", value: "no-settings" },
      asked: [[VERSION_ONE_FILE], [VERSION_TWO_FILE]],
    });
  });

  it("is settings-in-both-versions for a folder that holds both", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const runPath = readRunPath({
      repoRoot: repoRoot.value,
      versionOne: "present",
      versionTwo: "present",
    });

    expect(runPath).toEqual({
      result: {
        outcome: "failed",
        error: {
          context: "settings",
          failure: { kind: "settings-in-both-versions", repo: "/repo" },
        },
      },
      asked: [[VERSION_ONE_FILE], [VERSION_TWO_FILE]],
    });
  });
});
