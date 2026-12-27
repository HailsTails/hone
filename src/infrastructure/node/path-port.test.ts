import { describe, expect, it, vi } from "vitest";

import { createDefaultPathPort, createPathPort } from "./path-port.ts";

const workingDirectoryAt = (request: { readonly directory: string }) =>
  vi.fn<(request: Record<string, never>) => string>().mockReturnValue(request.directory);

const pathPortIn = (request: { readonly directory: string }) =>
  createPathPort({
    flavour: "posix",
    workingDirectory: workingDirectoryAt({ directory: request.directory }),
  });

const windowsPathPortIn = (request: { readonly directory: string }) =>
  createPathPort({
    flavour: "windows",
    workingDirectory: workingDirectoryAt({ directory: request.directory }),
  });

describe("createDefaultPathPort", () => {
  it("joins and splits paths with the host platform's path flavour", () => {
    const platformPort = createPathPort({
      flavour: "platform",
      workingDirectory: workingDirectoryAt({ directory: "/work" }),
    });
    const { join: joinDefault, directoryOf: directoryOfDefault } = createDefaultPathPort({});
    const { join: joinPlatform, directoryOf: directoryOfPlatform } = platformPort;

    const joined = joinDefault({ segments: ["a", "b", "c.ts"] });
    const directory = directoryOfDefault({ path: "a\\b" });
    const platformJoined = joinPlatform({ segments: ["a", "b", "c.ts"] });
    const platformDirectory = directoryOfPlatform({ path: "a\\b" });

    expect({ joined, directory }).toEqual({
      joined: platformJoined,
      directory: platformDirectory,
    });
  });
});

describe("createPathPort", () => {
  it("joins segments with POSIX separators", () => {
    const { join } = pathPortIn({ directory: "/work" });

    const joined = join({ segments: ["/repo", "src", "a.ts"] });

    expect(joined).toBe("/repo/src/a.ts");
  });

  it("joins segments normalising . and .. segments", () => {
    const { join } = pathPortIn({ directory: "/work" });

    const joined = join({ segments: ["a", "./b", "../c"] });

    expect(joined).toBe("a/c");
  });

  it("gives the relative path from one directory to another", () => {
    const relation = pathPortIn({ directory: "/work" }).relative({
      from: "/repo/a",
      to: "/repo/b/c.ts",
    });

    expect(relation).toEqual({ relation: "within-root", path: "../b/c.ts" });
  });

  it("gives the directory of a path", () => {
    const directory = pathPortIn({ directory: "/work" }).directoryOf({ path: "/repo/src/a.ts" });

    expect(directory).toBe("/repo/src");
  });

  it("converts a file URL to its absolute path", () => {
    const converted = pathPortIn({ directory: "/work" }).fromFileUrl({
      url: "file:///repo/src/a.ts",
    });

    expect(converted).toEqual({ outcome: "ok", value: "/repo/src/a.ts" });
  });

  it("refuses a non-file URL as not-a-file-url with the URL", () => {
    const converted = pathPortIn({ directory: "/work" }).fromFileUrl({
      url: "https://example.invalid/a.ts",
    });

    expect(converted).toEqual({
      outcome: "failed",
      error: {
        kind: "not-a-file-url",
        url: "https://example.invalid/a.ts",
        detail: expect.stringMatching(/.+/),
      },
    });
  });
});

describe("createPathPort resolve", () => {
  it("refuses a relative path when the working directory cannot be read", () => {
    const resolved = createPathPort({
      flavour: "posix",
      workingDirectory: vi
        .fn<(request: Record<string, never>) => string>()
        .mockThrow(new Error("ENOENT: process.cwd failed, no such file or directory")),
    }).resolve({ path: "a.ts" });

    expect(resolved).toEqual({
      outcome: "failed",
      error: { kind: "working-directory-unusable", path: "a.ts" },
    });
  });

  it("refuses a relative path when the working directory has no root", () => {
    const resolved = pathPortIn({ directory: "work" }).resolve({ path: "a.ts" });

    expect(resolved).toEqual({
      outcome: "failed",
      error: { kind: "working-directory-unusable", path: "a.ts" },
    });
  });

  it("resolves a relative path against the injected working directory", () => {
    const resolved = pathPortIn({ directory: "/work" }).resolve({ path: "a/b.ts" });

    expect(resolved).toEqual({
      outcome: "ok",
      value: "/work/a/b.ts",
    });
  });

  it("resolves an absolute path to itself", () => {
    const resolved = pathPortIn({ directory: "/work" }).resolve({ path: "/abs/x.ts" });

    expect(resolved).toEqual({
      outcome: "ok",
      value: "/abs/x.ts",
    });
  });

  it("normalises a .. segment that climbs out of the working directory", () => {
    const resolved = pathPortIn({ directory: "/work/sub" }).resolve({ path: "../a.ts" });

    expect(resolved).toEqual({
      outcome: "ok",
      value: "/work/a.ts",
    });
  });
});

describe("createPathPort relative", () => {
  it("absolutises relative arguments against the injected working directory", () => {
    const relation = pathPortIn({ directory: "/work/sub" }).relative({ from: "..", to: "x" });

    expect(relation).toEqual({
      relation: "within-root",
      path: "sub/x",
    });
  });

  it("gives the relative path between two absolute arguments", () => {
    const relation = pathPortIn({ directory: "/work/sub" }).relative({ from: "/a", to: "/a/b" });

    expect(relation).toEqual({
      relation: "within-root",
      path: "b",
    });
  });
});

describe("createPathPort with the win32 flavour", () => {
  it("converts a drive-rooted file URL to its backslashed drive path", () => {
    const converted = windowsPathPortIn({ directory: "C:\\work" }).fromFileUrl({
      url: "file:///C:/repo/packages/hone/src/hone.ts",
    });

    expect(converted).toEqual({
      outcome: "ok",
      value: "C:\\repo\\packages\\hone\\src\\hone.ts",
    });
  });

  it("gives the directory three levels above a drive-rooted file", () => {
    const { directoryOf } = windowsPathPortIn({ directory: "C:\\work" });

    const directory = directoryOf({
      path: directoryOf({
        path: directoryOf({
          path: "C:\\repo\\packages\\hone\\src\\hone.ts",
        }),
      }),
    });

    expect(directory).toBe("C:\\repo\\packages");
  });

  it("resolves a relative path against a drive-rooted working directory", () => {
    const resolved = windowsPathPortIn({ directory: "C:\\work" }).resolve({ path: "x" });

    expect(resolved).toEqual({
      outcome: "ok",
      value: "C:\\work\\x",
    });
  });

  it("resolves a path on another drive to itself", () => {
    const resolved = windowsPathPortIn({ directory: "C:\\work" }).resolve({ path: "D:\\other" });

    expect(resolved).toEqual({
      outcome: "ok",
      value: "D:\\other",
    });
  });

  it("normalises . and .. segments of a drive-rooted path", () => {
    const resolved = windowsPathPortIn({ directory: "C:\\work" }).resolve({
      path: "D:\\other\\.\\a\\..\\b",
    });

    expect(resolved).toEqual({ outcome: "ok", value: "D:\\other\\b" });
  });

  it("joins a drive-rooted path and a repository path into the backslashed OS form", () => {
    const { join } = windowsPathPortIn({ directory: "C:\\work" });

    const joined = join({ segments: ["C:\\repo", "src/a.ts"] });

    expect(joined).toBe("C:\\repo\\src\\a.ts");
  });

  it("gives the relative path between two drive-rooted paths in the forward-slashed repository form", () => {
    const relation = windowsPathPortIn({ directory: "C:\\work" }).relative({
      from: "C:\\repo",
      to: "C:\\repo\\src\\a.ts",
    });

    expect(relation).toEqual({ relation: "within-root", path: "src/a.ts" });
  });

  it("gives the relative path to a sibling of a drive-rooted path in the forward-slashed form", () => {
    const relation = windowsPathPortIn({ directory: "C:\\work" }).relative({
      from: "C:\\repo\\a",
      to: "C:\\repo\\b\\c.ts",
    });

    expect(relation).toEqual({ relation: "within-root", path: "../b/c.ts" });
  });
});

describe("createPathPort with the win32 flavour, paths on different roots", () => {
  it("gives different-root for the relative path between two drives", () => {
    const relation = windowsPathPortIn({ directory: "C:\\work" }).relative({
      from: "C:\\repo",
      to: "D:\\x",
    });

    expect(relation).toEqual({
      relation: "different-root",
    });
  });
});

describe("createPathPort joinRepository", () => {
  it("joins repository segments with forward slashes under the POSIX flavour", () => {
    const joined = pathPortIn({ directory: "/work" }).joinRepository({
      segments: ["engines", "walker", "runner"],
    });

    expect(joined).toBe("engines/walker/runner");
  });

  it("joins repository segments with forward slashes under the win32 flavour", () => {
    const joined = windowsPathPortIn({ directory: "C:\\work" }).joinRepository({
      segments: ["engines", "walker", "runner"],
    });

    expect(joined).toBe("engines/walker/runner");
  });

  it("normalises . and .. segments of a repository join under the win32 flavour", () => {
    const joined = windowsPathPortIn({ directory: "C:\\work" }).joinRepository({
      segments: ["infrastructure/engines/walker/loop-keyword", "../runner/x.ts"],
    });

    expect(joined).toBe("infrastructure/engines/walker/runner/x.ts");
  });

  it("drops a leading . root of a repository join under the win32 flavour", () => {
    const joined = windowsPathPortIn({ directory: "C:\\work" }).joinRepository({
      segments: [".", "engines", "walker"],
    });

    expect(joined).toBe("engines/walker");
  });
});

describe("createPathPort repositoryDirectoryOf", () => {
  it("gives the forward-slashed directory of a repository path under the POSIX flavour", () => {
    const repositoryDirectory = pathPortIn({ directory: "/work" }).repositoryDirectoryOf({
      path: "infrastructure/engines/walker/authored-class-or-this/class-keyword/a.ts",
    });

    expect(repositoryDirectory).toBe(
      "infrastructure/engines/walker/authored-class-or-this/class-keyword",
    );
  });
});
