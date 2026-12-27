import { assert, describe, expect, it, vi } from "vitest";

import type { FileRemovalPort } from "../../../../../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { Result } from "../../../../../domain/result.ts";
import { mapTextToJson } from "../../../../content-files/parsed-json.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import { createEslintRepository } from "./eslint-repository.ts";

const REPO_ROOT = "/repo";

const SETTINGS_FILE = "disciplines.json";

const posixPath = createPathPort({ flavour: "posix", workingDirectory: () => "/elsewhere" });

const PACKAGE_JSON = "packages/a/package.json";

const SUPPRESSIONS = "ci/lint-suppressions.json";

const PACKAGE_A = "packages/a";

const SLICE = "packages/a/disciplines.eslint.mjs";

const ROOT_PROJECTION = "disciplines.eslint.mjs";

const SOURCE = "src/a.ts";

const ESLINT_9_PACKAGE = '{ "version": "9.39.5" }';

const createFileTextPort = (answer: ReturnType<FileTextPort["read"]>) => ({
  read: vi.fn<FileTextPort["read"]>().mockReturnValue(answer),
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
  write: vi.fn<FileTextPort["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
});

const createFileRemovalPort = (
  answer: Result<
    void,
    { readonly kind: "unremovable"; readonly path: string; readonly detail: string }
  >,
) => ({
  remove: vi.fn<FileRemovalPort["remove"]>().mockReturnValue(answer),
});

const REMOVED = createFileRemovalPort({ outcome: "ok", value: undefined });

const UNREADABLE: ReturnType<FileTextPort["read"]> = {
  outcome: "failed",
  error: { kind: "unreadable", path: "/repo/packages/a/package.json", detail: "EACCES" },
};

describe("createEslintRepository, package scripts", () => {
  it("reads a package's package.json under the repository root and gives its scripts", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const packageJson = createRepoPath(PACKAGE_JSON);
    assert(packageJson.outcome === "ok");
    const fileText = createFileTextPort({
      outcome: "ok",
      value: '{ "name": "a", "scripts": { "lint": "eslint ." } }',
    });
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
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
    expect(fileText.read.mock.calls).toEqual([[{ path: "/repo/packages/a/package.json" }]]);
  });

  it("gives no scripts for a package.json without a scripts field", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const packageJson = createRepoPath(PACKAGE_JSON);
    assert(packageJson.outcome === "ok");
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText: createFileTextPort({ outcome: "ok", value: '{ "name": "a" }' }),
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const scripts = repository.packageScriptsAt({ packagePath: packageJson.value });

    expect(scripts).toEqual({
      outcome: "ok",
      value: {},
    });
  });

  it("fails as file-unreadable, naming the package.json, when it cannot be read", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const packageJson = createRepoPath(PACKAGE_JSON);
    assert(packageJson.outcome === "ok");
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText: createFileTextPort(UNREADABLE),
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const scripts = repository.packageScriptsAt({ packagePath: packageJson.value });

    expect(scripts).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", file: "packages/a/package.json", detail: "EACCES" },
    });
  });

  it("fails as tool-failed, naming the package.json, when it is not JSON", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const packageJson = createRepoPath(PACKAGE_JSON);
    assert(packageJson.outcome === "ok");
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText: createFileTextPort({ outcome: "ok", value: '{ "scripts": ' }),
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const scripts = repository.packageScriptsAt({ packagePath: packageJson.value });

    expect(scripts).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "package-manifest-unparseable",
          file: "packages/a/package.json",
          detail: { kind: "parser-text", parser: "json", text: expect.any(String) },
        },
      },
    });
  });
});

describe("createEslintRepository, suppressions", () => {
  it("reads a suppressions file under the repository root and gives its entries", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const suppressionsPath = createRepoPath(SUPPRESSIONS);
    assert(suppressionsPath.outcome === "ok");
    const fileText = createFileTextPort({
      outcome: "ok",
      value: '{ "src/a.ts": { "hone/no-class-authoring": { "count": 1 } } }',
    });
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText,
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const suppressions = repository.suppressionsAt({ location: suppressionsPath.value });

    expect(suppressions).toEqual({
      outcome: "ok",
      value: { "src/a.ts": { "hone/no-class-authoring": { count: 1 } } },
    });
    expect(fileText.read.mock.calls).toEqual([[{ path: "/repo/ci/lint-suppressions.json" }]]);
  });

  it("fails as file-unreadable, naming the suppressions file, when it cannot be read", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const suppressionsPath = createRepoPath(SUPPRESSIONS);
    assert(suppressionsPath.outcome === "ok");
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText: createFileTextPort(UNREADABLE),
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const suppressions = repository.suppressionsAt({ location: suppressionsPath.value });

    expect(suppressions).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", file: "ci/lint-suppressions.json", detail: "EACCES" },
    });
  });
});

describe("createEslintRepository, a folder's own ESLint config", () => {
  it("asks for every eslint.config name ESLint looks up in the folder, and finds none there unconfigured", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const packageA = createRepoPath(PACKAGE_A);
    assert(packageA.outcome === "ok");
    const fileText = {
      ...createFileTextPort(UNREADABLE),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
    };
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText,
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const folderConfiguration = repository.folderConfiguration({ folder: packageA.value });

    expect(folderConfiguration).toBe("unconfigured");
    expect(fileText.exists.mock.calls).toEqual([
      [{ path: "/repo/packages/a/eslint.config.js" }],
      [{ path: "/repo/packages/a/eslint.config.mjs" }],
      [{ path: "/repo/packages/a/eslint.config.cjs" }],
      [{ path: "/repo/packages/a/eslint.config.ts" }],
      [{ path: "/repo/packages/a/eslint.config.mts" }],
      [{ path: "/repo/packages/a/eslint.config.cts" }],
    ]);
  });

  it("finds a folder holding any one of those names configured", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const packageA = createRepoPath(PACKAGE_A);
    assert(packageA.outcome === "ok");
    const fileText = {
      ...createFileTextPort(UNREADABLE),
      exists: vi
        .fn<FileTextPort["exists"]>()
        .mockReturnValueOnce("absent")
        .mockReturnValueOnce("present")
        .mockReturnValue("absent"),
    };
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText,
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const folderConfiguration = repository.folderConfiguration({ folder: packageA.value });

    expect(folderConfiguration).toBe("configured");
  });
});

describe("createEslintRepository, projection files", () => {
  it("reads each asked projection under the repository root and gives its state keyed by its path", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const slice = createRepoPath(SLICE);
    assert(slice.outcome === "ok");
    const rootProjection = createRepoPath(ROOT_PROJECTION);
    assert(rootProjection.outcome === "ok");
    const fileText = createFileTextPort({ outcome: "ok", value: "export default [];\n" });
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText,
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const current = repository.projectionFiles.currentOf({
      files: [rootProjection.value, slice.value],
    });

    expect(current).toEqual({
      outcome: "ok",
      value: new Map([
        [ROOT_PROJECTION, { presence: "present", text: "export default [];\n" }],
        [SLICE, { presence: "present", text: "export default [];\n" }],
      ]),
    });
    expect(fileText.read).toHaveBeenNthCalledWith(1, { path: "/repo/disciplines.eslint.mjs" });
    expect(fileText.read).toHaveBeenNthCalledWith(2, {
      path: "/repo/packages/a/disciplines.eslint.mjs",
    });
  });

  it("gives a projection that is not on disk as absent", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const slice = createRepoPath(SLICE);
    assert(slice.outcome === "ok");
    const fileText = {
      ...createFileTextPort(UNREADABLE),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
    };
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText,
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const current = repository.projectionFiles.currentOf({ files: [slice.value] });

    expect(current).toEqual({
      outcome: "ok",
      value: new Map([[SLICE, { presence: "absent" }]]),
    });
  });

  it("fails as file-unreadable, naming the projection, when one asked projection cannot be read", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const slice = createRepoPath(SLICE);
    assert(slice.outcome === "ok");
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText: createFileTextPort(UNREADABLE),
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const current = repository.projectionFiles.currentOf({ files: [slice.value] });

    expect(current).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        file: "packages/a/disciplines.eslint.mjs",
        detail: "EACCES",
      },
    });
  });

  it("writes a projection under the repository root when its bytes differ", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const slice = createRepoPath(SLICE);
    assert(slice.outcome === "ok");
    const fileText = createFileTextPort({ outcome: "ok", value: "export default [];\n" });
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText,
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const written = repository.projectionFiles.writeAt({
      file: slice.value,
      text: "export default [{}];\n",
    });

    expect(written).toEqual({
      outcome: "ok",
      value: { path: "packages/a/disciplines.eslint.mjs", effect: "written" },
    });
    expect(fileText.write.mock.calls).toEqual([
      [{ path: "/repo/packages/a/disciplines.eslint.mjs", text: "export default [{}];\n" }],
    ]);
  });

  it("removes a projection under the repository root", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const slice = createRepoPath(SLICE);
    assert(slice.outcome === "ok");
    const fileRemoval = createFileRemovalPort({ outcome: "ok", value: undefined });
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText: createFileTextPort(UNREADABLE),
      fileRemoval,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const removal = repository.projectionFiles.removeAt({ file: slice.value });

    expect(removal).toEqual({
      outcome: "ok",
      value: undefined,
    });
    expect(fileRemoval.remove.mock.calls).toEqual([
      [{ path: "/repo/packages/a/disciplines.eslint.mjs" }],
    ]);
  });

  it("fails as tool-failed with the port's detail when a projection cannot be removed", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const slice = createRepoPath(SLICE);
    assert(slice.outcome === "ok");
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText: createFileTextPort(UNREADABLE),
      fileRemoval: createFileRemovalPort({
        outcome: "failed",
        error: {
          kind: "unremovable",
          path: "/repo/packages/a/disciplines.eslint.mjs",
          detail: "EPERM",
        },
      }),
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const removal = repository.projectionFiles.removeAt({ file: slice.value });

    expect(removal).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "projection-unremoved",
          file: "packages/a/disciplines.eslint.mjs",
          detail: "EPERM",
        },
      },
    });
  });

  it("reads the projection and a suppressions file at their Windows forms under the repository root", () => {
    const repoRoot = createAbsoluteRoot("C:\\repo");
    assert(repoRoot.outcome === "ok");
    const eslintSuppressions = createRepoPath("src/eslint-suppressions.json");
    assert(eslintSuppressions.outcome === "ok");
    const rootProjection = createRepoPath(ROOT_PROJECTION);
    assert(rootProjection.outcome === "ok");
    const fileText = createFileTextPort({ outcome: "ok", value: "{}" });
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText,
      fileRemoval: REMOVED,
      path: createPathPort({ flavour: "windows", workingDirectory: () => "C:\\repo" }),
      repoRoot: repoRoot.value,
    });

    repository.projectionFiles.currentOf({ files: [rootProjection.value] });

    repository.suppressionsAt({ location: eslintSuppressions.value });

    expect(fileText.read.mock.calls).toEqual([
      [{ path: "C:\\repo\\disciplines.eslint.mjs" }],
      [{ path: "C:\\repo\\src\\eslint-suppressions.json" }],
    ]);
  });

  it("writes a package slice at its Windows form under the repository root", () => {
    const repoRoot = createAbsoluteRoot("C:\\repo");
    assert(repoRoot.outcome === "ok");
    const slice = createRepoPath(SLICE);
    assert(slice.outcome === "ok");
    const fileText = {
      ...createFileTextPort(UNREADABLE),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
    };
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText,
      fileRemoval: REMOVED,
      path: createPathPort({ flavour: "windows", workingDirectory: () => "C:\\repo" }),
      repoRoot: repoRoot.value,
    });

    repository.projectionFiles.writeAt({ file: slice.value, text: "export default [];\n" });

    expect(fileText.write.mock.calls).toEqual([
      [{ path: "C:\\repo\\packages\\a\\disciplines.eslint.mjs", text: "export default [];\n" }],
    ]);
  });
});

describe("createEslintRepository, the config lookup", () => {
  it("fails naming a tracked package.json it cannot read while detecting the lookup", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const packageJson = createRepoPath(PACKAGE_JSON);
    assert(packageJson.outcome === "ok");
    const fileText = createFileTextPort({ outcome: "ok", value: ESLINT_9_PACKAGE });
    fileText.read.mockReturnValueOnce({ outcome: "ok", value: ESLINT_9_PACKAGE });
    fileText.read.mockReturnValueOnce({ outcome: "ok", value: ESLINT_9_PACKAGE });
    fileText.read.mockReturnValueOnce(UNREADABLE);
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText,
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const lookup = repository.configLookup({ trackedPaths: [packageJson.value] });

    expect(lookup).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", file: PACKAGE_JSON, detail: "EACCES" },
    });
  });

  it("fails the team config lookup naming a tracked package.json that does not parse", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const packageJson = createRepoPath(PACKAGE_JSON);
    assert(packageJson.outcome === "ok");
    const fileText = createFileTextPort({ outcome: "ok", value: ESLINT_9_PACKAGE });
    fileText.read.mockReturnValueOnce({ outcome: "ok", value: ESLINT_9_PACKAGE });
    fileText.read.mockReturnValueOnce({ outcome: "ok", value: ESLINT_9_PACKAGE });
    fileText.read.mockReturnValueOnce({ outcome: "ok", value: "{" });
    const parserWords = mapTextToJson({ text: "{" });
    assert(parserWords.outcome === "failed");
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText,
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const teamLookup = repository.teamConfigLookup({ trackedPaths: [packageJson.value] });

    expect(teamLookup).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "package-manifest-unparseable",
          file: PACKAGE_JSON,
          detail: parserWords.error,
        },
      },
    });
  });
  it("decides the repository-root lookup when ESLint 9 is installed and disciplines.json declares none, reading both under the root", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileText = createFileTextPort({ outcome: "ok", value: ESLINT_9_PACKAGE });
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText,
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const lookup = repository.configLookup({ trackedPaths: [] });

    expect(lookup).toEqual({ outcome: "ok", value: "repository-root" });
    expect(fileText.read).toHaveBeenNthCalledWith(1, { path: "/repo/disciplines.json" });
    expect(fileText.read).toHaveBeenNthCalledWith(2, {
      path: "/repo/node_modules/eslint/package.json",
    });
  });

  it("decides nearest-to-file when the installed ESLint cannot be read", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText: createFileTextPort(UNREADABLE),
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const lookup = repository.configLookup({ trackedPaths: [] });

    expect(lookup).toEqual({ outcome: "ok", value: "nearest-to-file" });
  });

  it("takes the lookup disciplines.json declares over the one ESLint 9 would give", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileText = createFileTextPort({
      outcome: "ok",
      value: '{ "version": "9.39.5", "eslintConfigLookup": "nearest-to-file" }',
    });
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText,
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const lookup = repository.configLookup({ trackedPaths: [] });

    expect(lookup).toEqual({ outcome: "ok", value: "nearest-to-file" });
    expect(fileText.read).toHaveBeenCalledExactlyOnceWith({ path: "/repo/disciplines.json" });
  });

  it("falls back to detection when disciplines.json declares a lookup that is not one of the two settings", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileText = createFileTextPort({
      outcome: "ok",
      value: '{ "version": "10.11.0", "eslintConfigLookup": "anywhere" }',
    });
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText,
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const lookup = repository.configLookup({ trackedPaths: [] });

    expect(lookup).toEqual({ outcome: "ok", value: "nearest-to-file" });
  });

  it("names disciplines.json when the repository root has no config for a root-only lookup", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileText = {
      ...createFileTextPort({
        outcome: "ok",
        value: '{ "version": "9.39.5", "eslintConfigLookup": "repository-root" }',
      }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
    };
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText,
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const teamLookup = repository.teamConfigLookup({ trackedPaths: [] });

    expect(teamLookup).toEqual({
      outcome: "failed",
      error: {
        kind: "team-config-unloadable",
        detail: { kind: "root-config-missing", settingsFile: "disciplines.json" },
      },
    });
  });

  it("names the repository root's eslint.config.js as the team config under the repository-root lookup", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileText = createFileTextPort({ outcome: "ok", value: ESLINT_9_PACKAGE });
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText,
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const teamLookup = repository.teamConfigLookup({ trackedPaths: [] });

    expect(teamLookup).toEqual({
      outcome: "ok",
      value: { kind: "repository-root", configFile: "/repo/eslint.config.js" },
    });
    expect(fileText.exists).toHaveBeenCalledExactlyOnceWith({ path: "/repo/eslint.config.js" });
  });

  it("gives the nearest-to-file team config lookup when the installed ESLint cannot be read", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText: createFileTextPort(UNREADABLE),
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const teamLookup = repository.teamConfigLookup({ trackedPaths: [] });

    expect(teamLookup).toEqual({
      outcome: "ok",
      value: { kind: "nearest-to-file" },
    });
  });
});

describe("createEslintRepository, source lines", () => {
  it("reads a source file under the repository root and gives its lines", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const source = createRepoPath(SOURCE);
    assert(source.outcome === "ok");
    const fileText = createFileTextPort({
      outcome: "ok",
      value: "class A {}\r\nxs.forEach(visit);\n",
    });
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText,
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const lines = repository.sourceLines({ file: source.value });

    expect(lines).toEqual({
      outcome: "ok",
      value: ["class A {}", "xs.forEach(visit);", ""],
    });
    expect(fileText.read).toHaveBeenCalledExactlyOnceWith({ path: "/repo/src/a.ts" });
  });

  it("fails as file-unreadable, naming the source file, when it cannot be read", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const source = createRepoPath(SOURCE);
    assert(source.outcome === "ok");
    const repository = createEslintRepository({
      settingsFile: SETTINGS_FILE,
      fileText: createFileTextPort(UNREADABLE),
      fileRemoval: REMOVED,
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const lines = repository.sourceLines({ file: source.value });

    expect(lines).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", file: "src/a.ts", detail: "EACCES" },
    });
  });
});
