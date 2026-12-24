import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import type { EslintProjectionFiles } from "../projection/projection-kinds.ts";
import { findLeftOverProjectionFiles } from "./projection-removals.ts";

const path = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

const createTeamProjectionFiles = (request: {
  readonly configuration: RepoPath;
  readonly declaration: RepoPath;
  readonly checks: RepoPath;
  readonly checksDeclaration: RepoPath;
  readonly tsConfiguration: RepoPath;
  readonly tsChecks: RepoPath;
}): EslintProjectionFiles => {
  return {
    checks: {
      mjs: {
        kind: "mjs",
        configuration: request.configuration,
        declaration: request.declaration,
        checks: request.checks,
        checksDeclaration: request.checksDeclaration,
        checksImport: "team.checks.mjs",
      },
      ts: {
        kind: "ts",
        configuration: request.tsConfiguration,
        checks: request.tsChecks,
        checksImport: "team.checks.js",
      },
    },
  };
};

describe("findLeftOverProjectionFiles", () => {
  it("finds a package's left-over files of the other kind at the selected roots", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const configuration = createRepoPath("team.eslint.mjs");
    assert(configuration.outcome === "ok");
    const declaration = createRepoPath("team.eslint.d.mts");
    assert(declaration.outcome === "ok");
    const checks = createRepoPath("team.checks.mjs");
    assert(checks.outcome === "ok");
    const checksDeclaration = createRepoPath("team.checks.d.mts");
    assert(checksDeclaration.outcome === "ok");
    const tsConfiguration = createRepoPath("team.eslint.ts");
    assert(tsConfiguration.outcome === "ok");
    const tsChecks = createRepoPath("team.checks.ts");
    assert(tsChecks.outcome === "ok");
    const projectionFiles = createTeamProjectionFiles({
      configuration: configuration.value,
      declaration: declaration.value,
      checks: checks.value,
      checksDeclaration: checksDeclaration.value,
      tsConfiguration: tsConfiguration.value,
      tsChecks: tsChecks.value,
    });
    const rootConfiguration = createRepoPath("hone.eslint.ts");
    assert(rootConfiguration.outcome === "ok");
    const web = createRepoPath("web");
    assert(web.outcome === "ok");
    const webConfiguration = createRepoPath("web/hone.eslint.ts");
    assert(webConfiguration.outcome === "ok");
    const exists = vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("present")
      .mockReturnValue("absent");

    const files = findLeftOverProjectionFiles({
      repoRoot: repoRoot.value,
      projectionKind: "ts",
      projectionFiles,
      fileText: { exists },
      path,
      slices: {
        root: { directory: undefined, file: rootConfiguration.value },
        packages: [{ directory: web.value, file: webConfiguration.value }],
      },
    });

    expect(files).toEqual([
      "team.eslint.mjs",
      "team.eslint.d.mts",
      "team.checks.mjs",
      "team.checks.d.mts",
      "web/team.eslint.mjs",
      "web/team.eslint.d.mts",
    ]);
  });

  it("probes only outputs of the other kind at the selected roots", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const configuration = createRepoPath("team.eslint.mjs");
    assert(configuration.outcome === "ok");
    const declaration = createRepoPath("team.eslint.d.mts");
    assert(declaration.outcome === "ok");
    const checks = createRepoPath("team.checks.mjs");
    assert(checks.outcome === "ok");
    const checksDeclaration = createRepoPath("team.checks.d.mts");
    assert(checksDeclaration.outcome === "ok");
    const tsConfiguration = createRepoPath("team.eslint.ts");
    assert(tsConfiguration.outcome === "ok");
    const tsChecks = createRepoPath("team.checks.ts");
    assert(tsChecks.outcome === "ok");
    const projectionFiles = createTeamProjectionFiles({
      configuration: configuration.value,
      declaration: declaration.value,
      checks: checks.value,
      checksDeclaration: checksDeclaration.value,
      tsConfiguration: tsConfiguration.value,
      tsChecks: tsChecks.value,
    });
    const rootConfiguration = createRepoPath("hone.eslint.ts");
    assert(rootConfiguration.outcome === "ok");
    const web = createRepoPath("web");
    assert(web.outcome === "ok");
    const webConfiguration = createRepoPath("web/hone.eslint.ts");
    assert(webConfiguration.outcome === "ok");
    const exists = vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("present")
      .mockReturnValue("absent");

    findLeftOverProjectionFiles({
      repoRoot: repoRoot.value,
      projectionKind: "ts",
      projectionFiles,
      fileText: { exists },
      path,
      slices: {
        root: { directory: undefined, file: rootConfiguration.value },
        packages: [{ directory: web.value, file: webConfiguration.value }],
      },
    });

    expect(exists.mock.calls).toEqual([
      [{ path: "/repo/team.eslint.mjs" }],
      [{ path: "/repo/team.eslint.d.mts" }],
      [{ path: "/repo/team.checks.mjs" }],
      [{ path: "/repo/team.checks.d.mts" }],
      [{ path: "/repo/web/team.eslint.mjs" }],
      [{ path: "/repo/web/team.eslint.d.mts" }],
      [{ path: "/repo/web/team.checks.mjs" }],
      [{ path: "/repo/web/team.checks.d.mts" }],
    ]);
  });

  it("selects the TypeScript files, the checks file among them, when projecting mjs", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const configuration = createRepoPath("team.eslint.mjs");
    assert(configuration.outcome === "ok");
    const declaration = createRepoPath("team.eslint.d.mts");
    assert(declaration.outcome === "ok");
    const checks = createRepoPath("team.checks.mjs");
    assert(checks.outcome === "ok");
    const checksDeclaration = createRepoPath("team.checks.d.mts");
    assert(checksDeclaration.outcome === "ok");
    const tsConfiguration = createRepoPath("team.eslint.ts");
    assert(tsConfiguration.outcome === "ok");
    const tsChecks = createRepoPath("team.checks.ts");
    assert(tsChecks.outcome === "ok");
    const projectionFiles = createTeamProjectionFiles({
      configuration: configuration.value,
      declaration: declaration.value,
      checks: checks.value,
      checksDeclaration: checksDeclaration.value,
      tsConfiguration: tsConfiguration.value,
      tsChecks: tsChecks.value,
    });
    const honeEslint = createRepoPath("hone.eslint.mjs");
    assert(honeEslint.outcome === "ok");
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");

    const files = findLeftOverProjectionFiles({
      repoRoot: repoRoot.value,
      projectionKind: "mjs",
      projectionFiles,
      fileText: { exists },
      path,
      slices: { root: { directory: undefined, file: honeEslint.value }, packages: [] },
    });

    expect({ files, probed: exists.mock.calls }).toEqual({
      files: ["team.eslint.ts", "team.checks.ts"],
      probed: [[{ path: "/repo/team.eslint.ts" }], [{ path: "/repo/team.checks.ts" }]],
    });
  });
});
