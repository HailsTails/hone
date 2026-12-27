import { assert, describe, expect, it, vi } from "vitest";

import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import type { Commit } from "../../../domain/repository/commit-types.ts";
import { createCommit } from "../../../domain/repository/commit.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import type { GitPort } from "../../ports/git-port.ts";
import { type MapSettingsTextToVendored, readVendoredChanges } from "./vendored-changes.ts";

const PATHS = {
  settingsFile: "config/hone.config.json",
  folder: "vendor/acme",
  changed: "vendor/acme/changed.ts",
  movedFrom: "vendor/acme/moved.ts",
  movedTo: "src/moved.ts",
};
const COMMIT = "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e";

const createLocated = (request: {
  readonly repoRoot: AbsolutePath;
  readonly commit: Commit;
  readonly settingsFile: RepoPath;
  readonly folder: RepoPath;
}) => {
  const { repoRoot, commit, settingsFile, folder } = request;
  const acme = { folder, outsideParty: "acme", version: "1.4.0" };
  return { acme, located: { repoRoot, commit, settingsFile, vendored: [acme], excluded: [] } };
};

describe("readVendoredChanges", () => {
  it("lists a changed path and the path a moved file left, against the settings text at the base", () => {
    const paths = PATHS;
    assert(areRepoPaths(paths));
    const root = createAbsoluteRoot("/repo");
    assert(root.outcome === "ok");
    const commit = createCommit(COMMIT);
    assert(commit.outcome === "ok");
    const { acme, located } = createLocated({
      ...paths,
      repoRoot: root.value,
      commit: commit.value,
    });
    const textInBase = vi.fn<GitPort["textInBase"]>().mockReturnValue({
      outcome: "ok",
      value: { presence: "present-in-base", text: "settings at the base" },
    });
    const mapSettingsTextToVendored = vi
      .fn<MapSettingsTextToVendored>()
      .mockReturnValue([{ ...acme, version: "1.4.0" }]);

    const changes = readVendoredChanges({
      ...located,
      git: { textInBase },
      mapSettingsTextToVendored,
      changedFiles: () => ({
        measured: "yes",
        paths: new Set([paths.changed, paths.movedTo]),
      }),
      renamed: () => ({
        measured: "yes",
        renamed: new Map([[paths.movedTo, { basePath: paths.movedFrom, content: "unchanged" }]]),
      }),
    });

    expect({
      changes,
      asked: textInBase.mock.calls,
      mapped: mapSettingsTextToVendored.mock.calls,
    }).toEqual({
      changes: {
        measured: "yes",
        folders: [{ ...acme, since: "same-version", files: [paths.changed, paths.movedFrom] }],
      },
      asked: [[{ repoRoot: "/repo", commit: located.commit, file: paths.settingsFile }]],
      mapped: [[{ text: "settings at the base" }]],
    });
  });

  it("leaves out a changed file the run excludes", () => {
    const paths = PATHS;
    assert(areRepoPaths(paths));
    const root = createAbsoluteRoot("/repo");
    assert(root.outcome === "ok");
    const commit = createCommit(COMMIT);
    assert(commit.outcome === "ok");
    const { acme, located } = createLocated({
      ...paths,
      repoRoot: root.value,
      commit: commit.value,
    });

    const changes = readVendoredChanges({
      ...located,
      excluded: [paths.changed],
      git: {
        textInBase: vi
          .fn<GitPort["textInBase"]>()
          .mockReturnValue({ outcome: "ok", value: { presence: "absent-from-base" } }),
      },
      mapSettingsTextToVendored: vi.fn<MapSettingsTextToVendored>(),
      changedFiles: () => ({ measured: "yes", paths: new Set([paths.changed, paths.movedFrom]) }),
      renamed: () => ({ measured: "yes", renamed: new Map() }),
    });

    expect(changes).toEqual({
      measured: "yes",
      folders: [{ ...acme, since: "new-version", files: [paths.movedFrom] }],
    });
  });

  it("calls each folder one with a new version when the base holds no settings file", () => {
    const paths = PATHS;
    assert(areRepoPaths(paths));
    const root = createAbsoluteRoot("/repo");
    assert(root.outcome === "ok");
    const commit = createCommit(COMMIT);
    assert(commit.outcome === "ok");
    const { acme, located } = createLocated({
      ...paths,
      repoRoot: root.value,
      commit: commit.value,
    });

    const changes = readVendoredChanges({
      ...located,
      git: {
        textInBase: vi
          .fn<GitPort["textInBase"]>()
          .mockReturnValue({ outcome: "ok", value: { presence: "absent-from-base" } }),
      },
      mapSettingsTextToVendored: vi.fn<MapSettingsTextToVendored>(),
      changedFiles: () => ({ measured: "yes", paths: new Set([paths.changed]) }),
      renamed: () => ({ measured: "yes", renamed: new Map() }),
    });

    expect(changes).toEqual({
      measured: "yes",
      folders: [{ ...acme, since: "new-version", files: [paths.changed] }],
    });
  });

  it("is unmeasured, with git's failure, when the settings file at the base can't be read", () => {
    const paths = PATHS;
    assert(areRepoPaths(paths));
    const root = createAbsoluteRoot("/repo");
    assert(root.outcome === "ok");
    const commit = createCommit(COMMIT);
    assert(commit.outcome === "ok");
    const { located } = createLocated({
      ...paths,
      repoRoot: root.value,
      commit: commit.value,
    });
    const failure = {
      kind: "git-failed",
      command: "git show",
      fault: { kind: "parser-text", parser: "git", text: "bad object" },
    } as const;

    const changes = readVendoredChanges({
      ...located,
      git: {
        textInBase: vi
          .fn<GitPort["textInBase"]>()
          .mockReturnValue({ outcome: "failed", error: failure }),
      },
      mapSettingsTextToVendored: vi.fn<MapSettingsTextToVendored>(),
      changedFiles: () => ({ measured: "yes", paths: new Set() }),
      renamed: () => ({ measured: "yes", renamed: new Map() }),
    });

    expect(changes).toEqual({
      measured: "no",
      base: { state: "git-failed", revision: located.commit, failure },
    });
  });

  it.each([
    {
      unread: "changed files",
      changed: { measured: "no", base: { state: "not-given" } },
      renamed: { measured: "yes", renamed: new Map() },
    },
    {
      unread: "renamed files",
      changed: { measured: "yes", paths: new Set<never>() },
      renamed: { measured: "no", base: { state: "not-given" } },
    },
  ] as const)("is unmeasured when the $unread are, reading no settings", ({ changed, renamed }) => {
    const paths = PATHS;
    assert(areRepoPaths(paths));
    const root = createAbsoluteRoot("/repo");
    assert(root.outcome === "ok");
    const commit = createCommit(COMMIT);
    assert(commit.outcome === "ok");
    const { located } = createLocated({
      ...paths,
      repoRoot: root.value,
      commit: commit.value,
    });
    const textInBase = vi.fn<GitPort["textInBase"]>();

    const changes = readVendoredChanges({
      ...located,
      git: { textInBase },
      mapSettingsTextToVendored: vi.fn<MapSettingsTextToVendored>(),
      changedFiles: () => changed,
      renamed: () => renamed,
    });

    expect({ changes, asked: textInBase.mock.calls }).toEqual({
      changes: { measured: "no", base: { state: "not-given" } },
      asked: [],
    });
  });
});
