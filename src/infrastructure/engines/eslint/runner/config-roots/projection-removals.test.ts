import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { repoPathOf } from "../../../../../domain/repository/repo-path-of.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import type { EslintProjectionFiles } from "../projection/projection-kinds.ts";
import { findLeftOverProjectionFiles } from "./projection-removals.ts";

const TEAM_FILE_NAMES = [
  "team.eslint.mjs",
  "team.eslint.d.mts",
  "team.checks.mjs",
  "team.checks.d.mts",
  "team.eslint.ts",
  "team.checks.ts",
  "team.version-one.mjs",
] as const;

const path = createDefaultPathPort({});

const mapTeamPathsToProjectionFiles = (request: {
  readonly paths: readonly RepoPath[];
}): EslintProjectionFiles => ({
  checks: {
    mjs: {
      kind: "mjs",
      configuration: request.paths[0],
      declaration: request.paths[1],
      checks: request.paths[2],
      checksDeclaration: request.paths[3],
      checksImport: "team.checks.mjs",
    },
    ts: {
      kind: "ts",
      configuration: request.paths[4],
      checks: request.paths[5],
      checksImport: "team.checks.js",
    },
  },
  versionOne: request.paths[6],
});

describe("findLeftOverProjectionFiles", () => {
  it("probes only outputs of the other kind at the selected roots, finding a package's left-over files", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const teamPaths = everyOk({ entries: TEAM_FILE_NAMES, resolve: createRepoPath });
    assert(teamPaths.outcome === "ok");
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
      projectionFiles: mapTeamPathsToProjectionFiles({ paths: teamPaths.value }),
      fileText: { exists },
      path,
      slices: {
        root: { directory: undefined, file: repoPathOf("hone.eslint.ts") },
        packages: [{ directory: repoPathOf("web"), file: repoPathOf("web/hone.eslint.ts") }],
      },
    });

    expect({ files, probed: exists.mock.calls }).toEqual({
      files: [
        "team.eslint.mjs",
        "team.eslint.d.mts",
        "team.checks.mjs",
        "team.checks.d.mts",
        "web/team.eslint.mjs",
        "web/team.eslint.d.mts",
      ],
      probed: [
        [{ path: "/repo/team.eslint.mjs" }],
        [{ path: "/repo/team.eslint.d.mts" }],
        [{ path: "/repo/team.checks.mjs" }],
        [{ path: "/repo/team.checks.d.mts" }],
        [{ path: "/repo/web/team.eslint.mjs" }],
        [{ path: "/repo/web/team.eslint.d.mts" }],
        [{ path: "/repo/web/team.checks.mjs" }],
        [{ path: "/repo/web/team.checks.d.mts" }],
      ],
    });
  });

  it("selects the TypeScript files, the checks file among them, when projecting mjs", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const teamPaths = everyOk({ entries: TEAM_FILE_NAMES, resolve: createRepoPath });
    assert(teamPaths.outcome === "ok");
    const honeEslint = createRepoPath("hone.eslint.mjs");
    assert(honeEslint.outcome === "ok");
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");

    const files = findLeftOverProjectionFiles({
      repoRoot: repoRoot.value,
      projectionKind: "mjs",
      projectionFiles: mapTeamPathsToProjectionFiles({ paths: teamPaths.value }),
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
