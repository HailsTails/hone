import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import type { EslintProjectionFiles } from "../projection/projection-kinds.ts";
import { findLeftOverProjectionFiles } from "./projection-removals.ts";

const TEAM_MJS_FILE_NAMES = [
  "team.eslint.mjs",
  "team.eslint.d.mts",
  "team.checks.mjs",
  "team.checks.d.mts",
] as const;

const TEAM_OTHER_FILE_NAMES = ["team.eslint.ts", "team.checks.ts"] as const;

const path = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

const createTeamProjectionFiles = (request: {
  readonly mjs: readonly [RepoPath, RepoPath, RepoPath, RepoPath];
  readonly other: readonly [RepoPath, RepoPath, RepoPath];
}): EslintProjectionFiles => {
  const [configuration, declaration, checks, checksDeclaration] = request.mjs;
  const [tsConfiguration, tsChecks] = request.other;
  return {
    checks: {
      mjs: {
        kind: "mjs",
        configuration,
        declaration,
        checks,
        checksDeclaration,
        checksImport: "team.checks.mjs",
      },
      ts: {
        kind: "ts",
        configuration: tsConfiguration,
        checks: tsChecks,
        checksImport: "team.checks.js",
      },
    },
  };
};

describe("findLeftOverProjectionFiles", () => {
  it("finds a package's left-over files of the other kind at the selected roots", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const mjsPaths = everyOk({ entries: TEAM_MJS_FILE_NAMES, resolve: createRepoPath });
    assert(mjsPaths.outcome === "ok");
    const otherPaths = everyOk({ entries: TEAM_OTHER_FILE_NAMES, resolve: createRepoPath });
    assert(otherPaths.outcome === "ok");
    const projectionFiles = createTeamProjectionFiles({
      mjs: mjsPaths.value,
      other: otherPaths.value,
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
    const mjsPaths = everyOk({ entries: TEAM_MJS_FILE_NAMES, resolve: createRepoPath });
    assert(mjsPaths.outcome === "ok");
    const otherPaths = everyOk({ entries: TEAM_OTHER_FILE_NAMES, resolve: createRepoPath });
    assert(otherPaths.outcome === "ok");
    const projectionFiles = createTeamProjectionFiles({
      mjs: mjsPaths.value,
      other: otherPaths.value,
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
    const mjsPaths = everyOk({ entries: TEAM_MJS_FILE_NAMES, resolve: createRepoPath });
    assert(mjsPaths.outcome === "ok");
    const otherPaths = everyOk({ entries: TEAM_OTHER_FILE_NAMES, resolve: createRepoPath });
    assert(otherPaths.outcome === "ok");
    const projectionFiles = createTeamProjectionFiles({
      mjs: mjsPaths.value,
      other: otherPaths.value,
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
