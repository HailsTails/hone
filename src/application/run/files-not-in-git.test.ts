import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import type { FileTextPort } from "../ports/file-system/file-text-port.ts";
import type { GitPort } from "../ports/git-port.ts";
import type { PathPort } from "../ports/host/path-port.ts";
import { readFilesNotInGit } from "./files-not-in-git.ts";

describe("readFilesNotInGit", () => {
  it("lists each TypeScript file, unless the settings exclude it or a fixture folder holds it", () => {
    const repo = createAbsoluteRoot("/repo");
    assert(repo.outcome === "ok");
    const paths = everyOk({
      entries: ["src/a.ts", "notes.md", "dist/b.ts", "src/fixtures/order.ts", "dist"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [a, notes, distB, orderFixture, dist] = paths.value;

    const files = readFilesNotInGit({
      git: {
        pathsNotInGit: vi.fn<GitPort["pathsNotInGit"]>().mockReturnValue({
          outcome: "ok",
          value: [
            { kind: "file", path: a },
            { kind: "file", path: notes },
            { kind: "file", path: distB },
            { kind: "file", path: orderFixture },
          ],
        }),
      },
      fileText: { exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present") },
      path: { join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/src/a.ts") },
      repoRoot: repo.value,
      excluded: [dist],
      fixtures: ["fixtures"],
      nestedRepositories: [],
    });

    expect(files).toEqual([{ kind: "file", path: "src/a.ts" }]);
  });

  it("leaves out a folder with its own hone.config.json, whether git tracks that file or not", () => {
    const repo = createAbsoluteRoot("/repo");
    assert(repo.outcome === "ok");
    const paths = everyOk({
      entries: [
        "src/a.ts",
        "packages/new/hone.config.json",
        "packages/new/x.ts",
        "packages/web/y.ts",
        "packages/web",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [a, newConfig, newX, webY, web] = paths.value;

    const files = readFilesNotInGit({
      git: {
        pathsNotInGit: vi.fn<GitPort["pathsNotInGit"]>().mockReturnValue({
          outcome: "ok",
          value: [
            { kind: "file", path: a },
            { kind: "file", path: newConfig },
            { kind: "file", path: newX },
            { kind: "file", path: webY },
          ],
        }),
      },
      fileText: { exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present") },
      path: { join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/src/a.ts") },
      repoRoot: repo.value,
      excluded: [],
      fixtures: [],
      nestedRepositories: [web],
    });

    expect(files).toEqual([{ kind: "file", path: "src/a.ts" }]);
  });

  it("lists a name it cannot hold as a repository path, unless an excluded folder holds it", () => {
    const repo = createAbsoluteRoot("/repo");
    assert(repo.outcome === "ok");
    const vendor = createRepoPath("vendor");
    assert(vendor.outcome === "ok");
    const kept = { kind: "no-repo-path", name: "tools/clone/" } as const;

    const files = readFilesNotInGit({
      git: {
        pathsNotInGit: vi.fn<GitPort["pathsNotInGit"]>().mockReturnValue({
          outcome: "ok",
          value: [kept, { kind: "no-repo-path", name: "vendor/clone/" }],
        }),
      },
      fileText: { exists: vi.fn<FileTextPort["exists"]>() },
      path: { join: vi.fn<PathPort["join"]>() },
      repoRoot: repo.value,
      excluded: [vendor.value],
      fixtures: [],
      nestedRepositories: [],
    });

    expect(files).toEqual([kept]);
  });

  it("leaves out a file that is not on disk, such as a broken link", () => {
    const repo = createAbsoluteRoot("/repo");
    assert(repo.outcome === "ok");
    const link = createRepoPath("src/link.ts");
    assert(link.outcome === "ok");
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("absent");

    const files = readFilesNotInGit({
      git: {
        pathsNotInGit: vi
          .fn<GitPort["pathsNotInGit"]>()
          .mockReturnValue({ outcome: "ok", value: [{ kind: "file", path: link.value }] }),
      },
      fileText: { exists },
      path: { join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/src/link.ts") },
      repoRoot: repo.value,
      excluded: [],
      fixtures: [],
      nestedRepositories: [],
    });

    expect(files).toEqual([]);
    expect(exists).toHaveBeenCalledExactlyOnceWith({ path: "/repo/src/link.ts" });
  });

  it("gives git's failure as an entry of its own when git cannot list the files", () => {
    const repo = createAbsoluteRoot("/repo");
    assert(repo.outcome === "ok");
    const failure = {
      kind: "git-failed",
      command: "git ls-files --others",
      detail: "no buffer",
    } as const;

    const files = readFilesNotInGit({
      git: {
        pathsNotInGit: vi
          .fn<GitPort["pathsNotInGit"]>()
          .mockReturnValue({ outcome: "failed", error: failure }),
      },
      fileText: { exists: vi.fn<FileTextPort["exists"]>() },
      path: { join: vi.fn<PathPort["join"]>() },
      repoRoot: repo.value,
      excluded: [],
      fixtures: [],
      nestedRepositories: [],
    });

    expect(files).toEqual([{ kind: "unlisted", failure }]);
  });
});
