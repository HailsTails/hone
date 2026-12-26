import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../application/ports/host/path-port.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import { createShownRequest, createUnplacedShownRequest } from "./shown-command-paths.ts";

describe("createShownRequest", () => {
  it("shows paths from the given repository through the install it runs from in that repository", () => {
    const path = createPathPort({ flavour: "posix", workingDirectory: () => "/" });
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>(),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const shown = createShownRequest({
      path,
      fileText,
      repo: "/repo",
      moduleUrl: "file:///repo/node_modules/@hailstails/hone/src/hone.ts",
    });

    expect(shown).toEqual({
      path,
      repoRoot: "/repo",
      link: {
        kind: "linked",
        installRoot: "/repo/node_modules/@hailstails/hone",
        linkRoot: "/repo/node_modules/@hailstails/hone",
      },
    });
  });

  it("shows paths from the given repository with no link when the install can't be found", () => {
    const path = createPathPort({ flavour: "posix", workingDirectory: () => "/" });
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>(),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const shown = createShownRequest({
      path,
      fileText,
      repo: "/repo",
      moduleUrl: "data:text/javascript,",
    });

    expect(shown).toEqual({ path, repoRoot: "/repo", link: { kind: "unlinked" } });
  });

  it("shows paths as they are when the repository can't be resolved", () => {
    const path: PathPort = {
      join: vi.fn<PathPort["join"]>(),
      joinRepository: vi.fn<PathPort["joinRepository"]>(),
      relative: vi.fn<PathPort["relative"]>(),
      directoryOf: vi.fn<PathPort["directoryOf"]>(),
      repositoryDirectoryOf: vi.fn<PathPort["repositoryDirectoryOf"]>(),
      resolve: vi.fn<PathPort["resolve"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "working-directory-unusable", path: "." },
      }),
      fromFileUrl: vi.fn<PathPort["fromFileUrl"]>(),
    };
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>(),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const shown = createShownRequest({
      path,
      fileText,
      repo: ".",
      moduleUrl: "file:///repo/node_modules/@hailstails/hone/src/hone.ts",
    });

    expect(shown).toEqual({ path, repoRoot: undefined, link: { kind: "unlinked" } });
  });
});

describe("createUnplacedShownRequest", () => {
  it("shows paths with no repository and no link", () => {
    const path = createPathPort({ flavour: "posix", workingDirectory: () => "/" });

    const shown = createUnplacedShownRequest({ path });

    expect(shown).toEqual({ path, repoRoot: undefined, link: { kind: "unlinked" } });
  });
});
