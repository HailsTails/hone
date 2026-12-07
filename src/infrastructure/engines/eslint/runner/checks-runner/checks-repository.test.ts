import { assert, describe, expect, it, vi } from "vitest";

import type { FileRemovalPort } from "../../../../../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import { checksRepositoryOver } from "./checks-repository.ts";

const REPO_ROOT = "/repo";

const posixPath = createPathPort({ flavour: "posix", workingDirectory: () => "/elsewhere" });

const PACKAGE_JSON = "packages/a/package.json";

const SUPPRESSIONS = "ci/lint-suppressions.json";

const SOURCE = "src/a.ts";

const REMOVED: FileRemovalPort = {
  remove: vi.fn<FileRemovalPort["remove"]>().mockReturnValue({ outcome: "ok", value: undefined }),
};

const createFileTextPort = (text: string): FileTextPort => ({
  read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: text }),
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
  write: vi.fn<FileTextPort["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
});

describe("checksRepositoryOver", () => {
  it("reads a package's scripts under the repository root", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const packageJson = createRepoPath(PACKAGE_JSON);
    assert(packageJson.outcome === "ok");
    const fileText = createFileTextPort('{ "scripts": { "lint": "eslint ." } }');
    const repository = checksRepositoryOver({
      fileText,
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const scripts = repository.packageScriptsAt({ packagePath: packageJson.value });

    expect(scripts).toEqual({
      outcome: "ok",
      value: { lint: "eslint ." },
    });
    expect(fileText.read).toHaveBeenCalledExactlyOnceWith({
      path: "/repo/packages/a/package.json",
    });
  });

  it("reads a suppressions file under the repository root", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const suppressionsPath = createRepoPath(SUPPRESSIONS);
    assert(suppressionsPath.outcome === "ok");
    const fileText = createFileTextPort("{}");
    const repository = checksRepositoryOver({
      fileText,
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const suppressions = repository.suppressionsAt({ location: suppressionsPath.value });

    expect(suppressions).toEqual({
      outcome: "ok",
      value: {},
    });
    expect(fileText.read).toHaveBeenCalledExactlyOnceWith({
      path: "/repo/ci/lint-suppressions.json",
    });
  });

  it("reads a source file's lines under the repository root", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const source = createRepoPath(SOURCE);
    assert(source.outcome === "ok");
    const fileText = createFileTextPort("const a = 1;\nconst b = 2;\n");
    const repository = checksRepositoryOver({
      fileText,
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const lines = repository.sourceLines({ file: source.value });

    expect(lines).toEqual({
      outcome: "ok",
      value: ["const a = 1;", "const b = 2;", ""],
    });
    expect(fileText.read).toHaveBeenCalledExactlyOnceWith({ path: "/repo/src/a.ts" });
  });

  it("reads the projection files through the file text port under the repository root", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const disciplinesEslint = createRepoPath("disciplines.eslint.mjs");
    assert(disciplinesEslint.outcome === "ok");
    const fileText = createFileTextPort("export default [];\n");
    const repository = checksRepositoryOver({
      fileText,
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    repository.projectionFiles.currentOf({ files: [disciplinesEslint.value] });

    expect(fileText.read).toHaveBeenCalledExactlyOnceWith({ path: "/repo/disciplines.eslint.mjs" });
  });
});
