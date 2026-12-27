import { assert, describe, expect, it, vi } from "vitest";

import type { FileRemovalPort } from "../../../../../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import type { CoreInstall } from "./core-install.ts";
import {
  createNamespacePluginImport,
  createProjectionFiles,
  createReusedRulesImport,
  currentProjection,
  pluginImportOf,
  projectionState,
  writeProjection,
} from "./projection.ts";

const PROJECTION_PATH = "disciplines.eslint.mjs";

const REPO_ROOT = "/repo";
const WINDOWS_REPO_ROOT = "C:\\repo";
const posixPath = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });
const windowsPath = createPathPort({ flavour: "windows", workingDirectory: () => "C:\\repo" });

const SOURCE_INSTALL: CoreInstall = { form: "source" };

const PACKAGED_INSTALL: CoreInstall = {
  form: "package",
  root: "/repo/node_modules/@hailstails/hone",
  name: "@hailstails/hone",
};

const enablingOnlyProjection = `import piece0 from "./node_modules/@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
];
`;

describe("pluginImportOf", () => {
  it("joins the piece root and plugin module and makes the result relative to the importing directory", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const join = vi
      .fn()
      .mockReturnValue(
        "/repo/node_modules/dc/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts",
      );
    const relative = vi.fn().mockReturnValue({
      relation: "within-root",
      path: "node_modules/dc/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts",
    });
    const path: PathPort = {
      join,
      joinRepository: vi.fn(),
      relative,
      directoryOf: vi.fn(),
      repositoryDirectoryOf: vi.fn(),
      resolve: vi.fn(),
      fromFileUrl: vi.fn(),
    };

    pluginImportOf({
      path,
      importingDirectory: repoRoot.value,
      install: SOURCE_INSTALL,
      pieceRoot:
        "/repo/node_modules/dc/infrastructure/engines/eslint/authored-class-or-this/class-keyword",
      pluginModule: "class-authoring.ts",
    });

    expect(join).toHaveBeenCalledWith({
      segments: [
        "/repo/node_modules/dc/infrastructure/engines/eslint/authored-class-or-this/class-keyword",
        "class-authoring.ts",
      ],
    });
    expect(relative).toHaveBeenCalledWith({
      from: "/repo",
      to: "/repo/node_modules/dc/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts",
    });
  });

  it("prefixes ./ to a module inside the repository", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const path: PathPort = {
      join: vi
        .fn()
        .mockReturnValue(
          "/repo/node_modules/dc/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts",
        ),
      joinRepository: vi.fn(),
      relative: vi.fn().mockReturnValue({
        relation: "within-root",
        path: "node_modules/dc/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts",
      }),
      directoryOf: vi.fn(),
      repositoryDirectoryOf: vi.fn(),
      resolve: vi.fn(),
      fromFileUrl: vi.fn(),
    };

    const pluginImport = pluginImportOf({
      path,
      importingDirectory: repoRoot.value,
      install: SOURCE_INSTALL,
      pieceRoot:
        "/repo/node_modules/dc/infrastructure/engines/eslint/authored-class-or-this/class-keyword",
      pluginModule: "class-authoring.ts",
    });

    expect(pluginImport).toEqual({
      placement: "importable",
      specifier:
        "./node_modules/dc/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts",
    });
  });

  it("keeps a module outside the repository as its ../ path", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const path: PathPort = {
      join: vi.fn().mockReturnValue("/team-rules/engines/eslint/debug-call/console-call/plugin.ts"),
      joinRepository: vi.fn(),
      relative: vi.fn().mockReturnValue({
        relation: "within-root",
        path: "../team-rules/engines/eslint/debug-call/console-call/plugin.ts",
      }),
      directoryOf: vi.fn(),
      repositoryDirectoryOf: vi.fn(),
      resolve: vi.fn(),
      fromFileUrl: vi.fn(),
    };

    const pluginImport = pluginImportOf({
      path,
      importingDirectory: repoRoot.value,
      install: SOURCE_INSTALL,
      pieceRoot: "/team-rules/engines/eslint/debug-call/console-call",
      pluginModule: "plugin.ts",
    });

    expect(pluginImport).toEqual({
      placement: "importable",
      specifier: "../team-rules/engines/eslint/debug-call/console-call/plugin.ts",
    });
  });

  it("imports a Windows piece inside the repository by a ./ specifier in forward slashes", () => {
    const windowsRepoRoot = createAbsoluteRoot(WINDOWS_REPO_ROOT);
    assert(windowsRepoRoot.outcome === "ok");

    const pluginImport = pluginImportOf({
      path: windowsPath,
      importingDirectory: windowsRepoRoot.value,
      install: SOURCE_INSTALL,
      pieceRoot:
        "C:\\repo\\tools\\discipline\\infrastructure\\engines\\eslint\\authored-class-or-this\\class-keyword",
      pluginModule: "class-authoring.ts",
    });

    expect(pluginImport).toEqual({
      placement: "importable",
      specifier:
        "./tools/discipline/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts",
    });
  });

  it("reports a piece on another drive from the repository as piece-on-another-root", () => {
    const windowsRepoRoot = createAbsoluteRoot(WINDOWS_REPO_ROOT);
    assert(windowsRepoRoot.outcome === "ok");

    const pluginImport = pluginImportOf({
      path: windowsPath,
      importingDirectory: windowsRepoRoot.value,
      install: SOURCE_INSTALL,
      pieceRoot: "D:\\dc\\infrastructure\\engines\\eslint\\authored-class-or-this\\class-keyword",
      pluginModule: "class-authoring.ts",
    });

    expect(pluginImport).toEqual({ placement: "piece-on-another-root" });
  });

  it("imports a shipped piece of a packaged core install by the package name and its path inside the package", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const pluginImport = pluginImportOf({
      path: posixPath,
      importingDirectory: repoRoot.value,
      install: PACKAGED_INSTALL,
      pieceRoot:
        "/repo/node_modules/@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword",
      pluginModule: "class-authoring.js",
    });

    expect(pluginImport).toEqual({
      placement: "importable",
      specifier:
        "@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.js",
    });
  });

  it("imports a shipped piece of a scoped package installed through a package store by the package name", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const pluginImport = pluginImportOf({
      path: posixPath,
      importingDirectory: repoRoot.value,
      install: {
        form: "package",
        root: "/repo/node_modules/.pnpm/node_modules/@team/hone",
        name: "@team/hone",
      },
      pieceRoot:
        "/repo/node_modules/.pnpm/node_modules/@team/hone/infrastructure/engines/eslint/claimed-type/explicit-any",
      pluginModule: "explicit-any.js",
    });

    expect(pluginImport).toEqual({
      placement: "importable",
      specifier:
        "@team/hone/infrastructure/engines/eslint/claimed-type/explicit-any/explicit-any.js",
    });
  });

  it("imports a shipped piece of a packaged install on Windows by the package name in forward slashes", () => {
    const windowsRepoRoot = createAbsoluteRoot(WINDOWS_REPO_ROOT);
    assert(windowsRepoRoot.outcome === "ok");

    const pluginImport = pluginImportOf({
      path: windowsPath,
      importingDirectory: windowsRepoRoot.value,
      install: { form: "package", root: "C:\\repo\\node_modules\\team-hone", name: "team-hone" },
      pieceRoot:
        "C:\\repo\\node_modules\\team-hone\\infrastructure\\engines\\eslint\\authored-class-or-this\\class-keyword",
      pluginModule: "class-authoring.js",
    });

    expect(pluginImport).toEqual({
      placement: "importable",
      specifier:
        "team-hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.js",
    });
  });

  it("imports a shipped piece of a scoped package installed on Windows under a two-segment root by the package name in forward slashes", () => {
    const windowsRepoRoot = createAbsoluteRoot(WINDOWS_REPO_ROOT);
    assert(windowsRepoRoot.outcome === "ok");

    const pluginImport = pluginImportOf({
      path: windowsPath,
      importingDirectory: windowsRepoRoot.value,
      install: {
        form: "package",
        root: "C:\\repo\\node_modules\\@hailstails\\hone",
        name: "@hailstails/hone",
      },
      pieceRoot:
        "C:\\repo\\node_modules\\@hailstails\\hone\\infrastructure\\engines\\eslint\\authored-class-or-this\\class-keyword",
      pluginModule: "class-authoring.js",
    });

    expect(pluginImport).toEqual({
      placement: "importable",
      specifier:
        "@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.js",
    });
  });

  it("keeps the repository's own piece, outside a packaged core install, as its relative path", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const pluginImport = pluginImportOf({
      path: posixPath,
      importingDirectory: repoRoot.value,
      install: PACKAGED_INSTALL,
      pieceRoot: "/repo/tools/team-rules/engines/eslint/debug-call/console-call",
      pluginModule: "plugin.ts",
    });

    expect(pluginImport).toEqual({
      placement: "importable",
      specifier: "./tools/team-rules/engines/eslint/debug-call/console-call/plugin.ts",
    });
  });
});

describe("createReusedRulesImport", () => {
  it("imports a packaged install's reused rules through the package's reused-rules export", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const install: CoreInstall = PACKAGED_INSTALL;

    const imported = createReusedRulesImport({
      path: posixPath,
      importingDirectory: repoRoot.value,
      installRoot: "/repo/node_modules/@hailstails/hone",
      install,
      reuses: "typescript-eslint",
    });

    expect(imported).toEqual({
      placement: "importable",
      specifier: "@hailstails/hone/reused-rules/typescript-eslint",
    });
  });

  it("imports a source install's reused rules from the entry file at the top of its source", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const install: CoreInstall = SOURCE_INSTALL;

    const imported = createReusedRulesImport({
      path: posixPath,
      importingDirectory: repoRoot.value,
      installRoot: "/repo/tools/hone",
      install,
      reuses: "eslint",
    });

    expect(imported).toEqual({
      placement: "importable",
      specifier: "./tools/hone/src/reused-eslint-rules.ts",
    });
  });
});

describe("createNamespacePluginImport", () => {
  it("imports a packaged install's namespace plugin through the package's namespace-plugin export", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const install: CoreInstall = PACKAGED_INSTALL;

    const imported = createNamespacePluginImport({
      path: posixPath,
      importingDirectory: repoRoot.value,
      installRoot: "/repo/node_modules/@hailstails/hone",
      install,
    });

    expect(imported).toEqual({
      placement: "importable",
      specifier: "@hailstails/hone/namespace-plugin",
    });
  });

  it("imports a source install's namespace plugin from the entry file at the top of its source", () => {
    const app = createAbsoluteRoot("/repo/packages/app");
    assert(app.outcome === "ok");
    const install: CoreInstall = SOURCE_INSTALL;

    const imported = createNamespacePluginImport({
      path: posixPath,
      importingDirectory: app.value,
      installRoot: "/repo/tools/hone",
      install,
    });

    expect(imported).toEqual({
      placement: "importable",
      specifier: "../../tools/hone/src/namespace-plugin.ts",
    });
  });
});

describe("projectionState", () => {
  it("is missing when there is no projection file", () => {
    const state = projectionState({
      current: { presence: "absent" },
      generated: enablingOnlyProjection,
    });

    expect(state).toBe("missing");
  });

  it("is current when the file's bytes equal the generation", () => {
    const state = projectionState({
      current: { presence: "present", text: enablingOnlyProjection },
      generated: enablingOnlyProjection,
    });

    expect(state).toBe("current");
  });

  it("is out-of-date when the file differs only by its trailing newline", () => {
    const state = projectionState({
      current: { presence: "present", text: "export default [];" },
      generated: "export default [];\n",
    });

    expect(state).toBe("out-of-date");
  });

  it("is out-of-date when the file is hand-edited", () => {
    const state = projectionState({
      current: { presence: "present", text: "export default [];\n" },
      generated: enablingOnlyProjection,
    });

    expect(state).toBe("out-of-date");
  });
});

describe("currentProjection", () => {
  it("reads a projection with CRLF line endings as the same text with LF line endings", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const projectionPath = createRepoPath(PROJECTION_PATH);
    assert(projectionPath.outcome === "ok");
    const fileText: FileTextPort = {
      read: vi.fn().mockReturnValue({ outcome: "ok", value: "export default [\r\n];\r\n" }),
      exists: vi.fn().mockReturnValue("present"),
      write: vi.fn(),
    };

    const projection = currentProjection({
      fileText,
      path: posixPath,
      repoRoot: repoRoot.value,
      file: projectionPath.value,
    });

    expect(projection).toEqual({
      outcome: "ok",
      value: { presence: "present", text: "export default [\n];\n" },
    });
  });
});

describe("writeProjection", () => {
  it("leaves a projection that differs only by CRLF line endings alone, and reports it unchanged", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const projectionPath = createRepoPath(PROJECTION_PATH);
    assert(projectionPath.outcome === "ok");
    const write = vi.fn().mockReturnValue({ outcome: "ok", value: undefined });
    const fileText: FileTextPort = {
      read: vi.fn().mockReturnValue({ outcome: "ok", value: "export default [\r\n];\r\n" }),
      exists: vi.fn().mockReturnValue("present"),
      write,
    };

    const written = writeProjection({
      fileText,
      path: posixPath,
      repoRoot: repoRoot.value,
      file: projectionPath.value,
      text: "export default [\n];\n",
    });

    expect({ written, writes: write.mock.calls }).toEqual({
      written: { outcome: "ok", value: { path: "disciplines.eslint.mjs", effect: "unchanged" } },
      writes: [],
    });
  });

  it("writes disciplines.eslint.mjs at the repo root when no projection exists, and reports it written", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const projectionPath = createRepoPath(PROJECTION_PATH);
    assert(projectionPath.outcome === "ok");
    const write = vi.fn().mockReturnValue({ outcome: "ok", value: undefined });
    const fileText: FileTextPort = {
      read: vi.fn(),
      exists: vi.fn().mockReturnValue("absent"),
      write,
    };

    const written = writeProjection({
      fileText,
      path: posixPath,
      repoRoot: repoRoot.value,
      file: projectionPath.value,
      text: enablingOnlyProjection,
    });

    expect(written).toEqual({
      outcome: "ok",
      value: { path: "disciplines.eslint.mjs", effect: "written" },
    });
    expect(write).toHaveBeenCalledWith({
      path: "/repo/disciplines.eslint.mjs",
      text: enablingOnlyProjection,
    });
  });

  it("rewrites a projection whose bytes differ, and reports it written", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const projectionPath = createRepoPath(PROJECTION_PATH);
    assert(projectionPath.outcome === "ok");
    const write = vi.fn().mockReturnValue({ outcome: "ok", value: undefined });
    const fileText: FileTextPort = {
      read: vi.fn().mockReturnValue({ outcome: "ok", value: "export default [];\n" }),
      exists: vi.fn().mockReturnValue("present"),
      write,
    };

    const written = writeProjection({
      fileText,
      path: posixPath,
      repoRoot: repoRoot.value,
      file: projectionPath.value,
      text: enablingOnlyProjection,
    });

    expect(written).toEqual({
      outcome: "ok",
      value: { path: "disciplines.eslint.mjs", effect: "written" },
    });
    expect(write).toHaveBeenCalledWith({
      path: "/repo/disciplines.eslint.mjs",
      text: enablingOnlyProjection,
    });
  });

  it("leaves a byte-identical projection alone, and reports it unchanged", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const projectionPath = createRepoPath(PROJECTION_PATH);
    assert(projectionPath.outcome === "ok");
    const write = vi.fn().mockReturnValue({ outcome: "ok", value: undefined });
    const fileText: FileTextPort = {
      read: vi.fn().mockReturnValue({ outcome: "ok", value: enablingOnlyProjection }),
      exists: vi.fn().mockReturnValue("present"),
      write,
    };

    const written = writeProjection({
      fileText,
      path: posixPath,
      repoRoot: repoRoot.value,
      file: projectionPath.value,
      text: enablingOnlyProjection,
    });

    expect(written).toEqual({
      outcome: "ok",
      value: { path: "disciplines.eslint.mjs", effect: "unchanged" },
    });
    expect(write).not.toHaveBeenCalled();
  });

  it("reports an existing projection it cannot read as file-unreadable", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const projectionPath = createRepoPath(PROJECTION_PATH);
    assert(projectionPath.outcome === "ok");
    const fileText: FileTextPort = {
      read: vi.fn().mockReturnValue({
        outcome: "failed",
        error: { kind: "unreadable", path: "/repo/disciplines.eslint.mjs", detail: "EACCES" },
      }),
      exists: vi.fn().mockReturnValue("present"),
      write: vi.fn(),
    };

    const written = writeProjection({
      fileText,
      path: posixPath,
      repoRoot: repoRoot.value,
      file: projectionPath.value,
      text: enablingOnlyProjection,
    });

    expect(written).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", file: "disciplines.eslint.mjs", detail: "EACCES" },
    });
  });

  it("reports a projection it cannot write as tool-failed carrying the port's detail", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const projectionPath = createRepoPath(PROJECTION_PATH);
    assert(projectionPath.outcome === "ok");
    const fileText: FileTextPort = {
      read: vi.fn(),
      exists: vi.fn().mockReturnValue("absent"),
      write: vi.fn().mockReturnValue({
        outcome: "failed",
        error: { kind: "unwritable", path: "/repo/disciplines.eslint.mjs", detail: "EROFS" },
      }),
    };

    const written = writeProjection({
      fileText,
      path: posixPath,
      repoRoot: repoRoot.value,
      file: projectionPath.value,
      text: enablingOnlyProjection,
    });

    expect(written).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "projection-unwritten", file: "disciplines.eslint.mjs", detail: "EROFS" },
      },
    });
  });
});

describe("projection file location on Windows", () => {
  it("asks the file port whether the projection exists, and reads it, at its Windows form under the repo root", () => {
    const windowsRepoRoot = createAbsoluteRoot(WINDOWS_REPO_ROOT);
    assert(windowsRepoRoot.outcome === "ok");
    const projectionPath = createRepoPath(PROJECTION_PATH);
    assert(projectionPath.outcome === "ok");
    const exists = vi.fn().mockReturnValue("present");
    const read = vi.fn().mockReturnValue({ outcome: "ok", value: enablingOnlyProjection });
    const fileText: FileTextPort = { read, exists, write: vi.fn() };

    currentProjection({
      fileText,
      path: windowsPath,
      repoRoot: windowsRepoRoot.value,
      file: projectionPath.value,
    });

    expect({ exists: exists.mock.calls, read: read.mock.calls }).toEqual({
      exists: [[{ path: "C:\\repo\\disciplines.eslint.mjs" }]],
      read: [[{ path: "C:\\repo\\disciplines.eslint.mjs" }]],
    });
  });

  it("writes the projection at its Windows form under the repo root", () => {
    const windowsRepoRoot = createAbsoluteRoot(WINDOWS_REPO_ROOT);
    assert(windowsRepoRoot.outcome === "ok");
    const projectionPath = createRepoPath(PROJECTION_PATH);
    assert(projectionPath.outcome === "ok");
    const write = vi.fn().mockReturnValue({ outcome: "ok", value: undefined });
    const fileText: FileTextPort = {
      read: vi.fn(),
      exists: vi.fn().mockReturnValue("absent"),
      write,
    };

    writeProjection({
      fileText,
      path: windowsPath,
      repoRoot: windowsRepoRoot.value,
      file: projectionPath.value,
      text: enablingOnlyProjection,
    });

    expect(write.mock.calls).toEqual([
      [{ path: "C:\\repo\\disciplines.eslint.mjs", text: enablingOnlyProjection }],
    ]);
  });
});

describe("createProjectionFiles", () => {
  it("reads the asked projection file under the repository root and gives its state", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const projectionPath = createRepoPath(PROJECTION_PATH);
    assert(projectionPath.outcome === "ok");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: "export default [];\r\n" });
    const fileText: FileTextPort = {
      read,
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      write: vi.fn(),
    };
    const files = createProjectionFiles({
      fileText,
      fileRemoval: { remove: vi.fn() },
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const current = files.readAt({ file: projectionPath.value });

    expect({ current, read: read.mock.calls }).toEqual({
      current: { outcome: "ok", value: { presence: "present", text: "export default [];\n" } },
      read: [[{ path: "/repo/disciplines.eslint.mjs" }]],
    });
  });

  it("is tool-failed, naming the projection file and why, when it cannot be removed", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const projectionPath = createRepoPath(PROJECTION_PATH);
    assert(projectionPath.outcome === "ok");
    const fileText: FileTextPort = { read: vi.fn(), exists: vi.fn(), write: vi.fn() };
    const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "unremovable", path: "/repo/disciplines.eslint.mjs", detail: "EBUSY" },
    });
    const files = createProjectionFiles({
      fileText,
      fileRemoval: { remove },
      path: posixPath,
      repoRoot: repoRoot.value,
    });

    const removal = files.removeAt({ file: projectionPath.value });

    expect({ removal, removed: remove.mock.calls }).toEqual({
      removal: {
        outcome: "failed",
        error: {
          kind: "tool-failed",
          detail: {
            kind: "projection-unremoved",
            file: "disciplines.eslint.mjs",
            detail: "EBUSY",
          },
        },
      },
      removed: [[{ path: "/repo/disciplines.eslint.mjs" }]],
    });
  });
});
