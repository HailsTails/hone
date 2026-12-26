import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { directoryOf, fileNameOf, filesNamed, repositoryDirectoryOf } from "./checks-paths.ts";

describe("directoryOf", () => {
  it("gives the folder a file sits in", () => {
    const packageManifest = createRepoPath("packages/a/package.json");
    assert(packageManifest.outcome === "ok");

    const directory = directoryOf({ path: packageManifest.value });

    expect(directory).toBe("packages/a");
  });

  it("gives an empty name for a file at the repository root", () => {
    const packageManifest = createRepoPath("package.json");
    assert(packageManifest.outcome === "ok");

    const directory = directoryOf({ path: packageManifest.value });

    expect(directory).toBe("");
  });
});

describe("repositoryDirectoryOf", () => {
  it("gives the folder a file sits in as a repository path", () => {
    const packageManifest = createRepoPath("packages/a/package.json");
    assert(packageManifest.outcome === "ok");

    const repositoryDirectory = repositoryDirectoryOf({ path: packageManifest.value });

    expect(repositoryDirectory).toBe("packages/a");
  });

  it("names the repository root for a file at the root", () => {
    const packageManifest = createRepoPath("package.json");
    assert(packageManifest.outcome === "ok");

    const repositoryDirectory = repositoryDirectoryOf({ path: packageManifest.value });

    expect(repositoryDirectory).toBe("repo-root");
  });
});

describe("fileNameOf", () => {
  it("gives the last segment of a path", () => {
    const packageManifest = createRepoPath("packages/a/package.json");
    assert(packageManifest.outcome === "ok");

    const fileName = fileNameOf({ path: packageManifest.value });

    expect(fileName).toBe("package.json");
  });
});

describe("filesNamed", () => {
  it("gives the tracked paths whose file name is the one asked for, at any depth", () => {
    const packageManifest = createRepoPath("package.json");
    assert(packageManifest.outcome === "ok");
    const aPackageManifest = createRepoPath("packages/a/package.json");
    assert(aPackageManifest.outcome === "ok");
    const srcA = createRepoPath("packages/a/src/a.ts");
    assert(srcA.outcome === "ok");

    const named = filesNamed({
      trackedPaths: [packageManifest.value, aPackageManifest.value, srcA.value],
      name: "package.json",
    });

    expect(named).toEqual(["package.json", "packages/a/package.json"]);
  });
});
