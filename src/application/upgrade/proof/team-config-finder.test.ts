import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import { findTeamConfigs, type TeamConfigsRequest } from "./team-config-finder.ts";

const PROJECTION = "disciplines.eslint.mjs";

const SLICE = "packages/a/disciplines.eslint.mjs";

const IMPORTING =
  'import disciplines from "./disciplines.eslint.mjs";\nexport default [...disciplines];\n';

const UNRELATED = "export default [];\n";

const createTeamConfigsRequest = (
  overrides: Pick<TeamConfigsRequest, "repoRoot" | "projections"> & Partial<TeamConfigsRequest>,
): TeamConfigsRequest => ({
  fileText: { read: vi.fn<FileTextPort["read"]>() },
  path: { join: vi.fn<PathPort["join"]>() },
  trackedPaths: [],
  removed: [],
  ...overrides,
});

const fileTextHolding = (request: { readonly text: string }): Pick<FileTextPort, "read"> => ({
  read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: request.text }),
});

describe("findTeamConfigs", () => {
  it("finds the one tracked script whose static import resolves to the version 1 projection", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: IMPORTING })
      .mockReturnValueOnce({ outcome: "ok", value: UNRELATED });
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");
    const eslintConfig = createRepoPath("eslint.config.mjs");
    assert(eslintConfig.outcome === "ok");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const readme = createRepoPath("README.md");
    assert(readme.outcome === "ok");
    const request = createTeamConfigsRequest({
      repoRoot: repoRoot.value,
      projections: [projection.value],
      trackedPaths: [eslintConfig.value, source.value, projection.value, readme.value],
      fileText: { read },
      path: {
        join: vi
          .fn<PathPort["join"]>()
          .mockReturnValueOnce("/repo/eslint.config.mjs")
          .mockReturnValueOnce("/repo/src/a.ts"),
      },
    });

    const teamConfigs = findTeamConfigs(request);

    expect(teamConfigs).toEqual({
      outcome: "ok",
      value: [
        {
          projection: "disciplines.eslint.mjs",
          teamConfigs: [{ file: "eslint.config.mjs", text: IMPORTING }],
        },
      ],
    });
    expect(read.mock.calls).toEqual([
      [{ path: "/repo/eslint.config.mjs" }],
      [{ path: "/repo/src/a.ts" }],
    ]);
  });

  it("finds the config of each projection, the root one and a package slice, reading every script once", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: IMPORTING })
      .mockReturnValueOnce({ outcome: "ok", value: IMPORTING });
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");
    const slice = createRepoPath(SLICE);
    assert(slice.outcome === "ok");
    const rootConfig = createRepoPath("eslint.config.mjs");
    assert(rootConfig.outcome === "ok");
    const sliceConfig = createRepoPath("packages/a/eslint.config.mjs");
    assert(sliceConfig.outcome === "ok");
    const request = createTeamConfigsRequest({
      repoRoot: repoRoot.value,
      trackedPaths: [rootConfig.value, sliceConfig.value, projection.value, slice.value],
      projections: [projection.value, slice.value],
      fileText: { read },
      path: {
        join: vi
          .fn<PathPort["join"]>()
          .mockReturnValueOnce("/repo/eslint.config.mjs")
          .mockReturnValueOnce("/repo/packages/a/eslint.config.mjs"),
      },
    });

    const teamConfigs = findTeamConfigs(request);

    expect(teamConfigs).toEqual({
      outcome: "ok",
      value: [
        {
          projection: "disciplines.eslint.mjs",
          teamConfigs: [{ file: "eslint.config.mjs", text: IMPORTING }],
        },
        {
          projection: "packages/a/disciplines.eslint.mjs",
          teamConfigs: [{ file: "packages/a/eslint.config.mjs", text: IMPORTING }],
        },
      ],
    });
    expect(read.mock.calls).toEqual([
      [{ path: "/repo/eslint.config.mjs" }],
      [{ path: "/repo/packages/a/eslint.config.mjs" }],
    ]);
  });

  it("resolves the import relative to the importing file", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const nested = 'import disciplines from "../disciplines.eslint.mjs";\n';
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");
    const nestedConfig = createRepoPath("config/eslint.config.mjs");
    assert(nestedConfig.outcome === "ok");
    const request = createTeamConfigsRequest({
      repoRoot: repoRoot.value,
      projections: [projection.value],
      trackedPaths: [nestedConfig.value],
      fileText: fileTextHolding({ text: nested }),
      path: {
        join: vi.fn<PathPort["join"]>().mockReturnValueOnce("/repo/config/eslint.config.mjs"),
      },
    });

    const teamConfigs = findTeamConfigs(request);

    expect(teamConfigs).toEqual({
      outcome: "ok",
      value: [
        {
          projection: "disciplines.eslint.mjs",
          teamConfigs: [{ file: "config/eslint.config.mjs", text: nested }],
        },
      ],
    });
  });

  it("refuses naming the projection when no tracked script imports it and an ESLint config sits beside it", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");
    const eslintConfig = createRepoPath("eslint.config.mjs");
    assert(eslintConfig.outcome === "ok");
    const request = createTeamConfigsRequest({
      repoRoot: repoRoot.value,
      projections: [projection.value],
      trackedPaths: [eslintConfig.value],
      fileText: fileTextHolding({ text: UNRELATED }),
      path: { join: vi.fn<PathPort["join"]>().mockReturnValueOnce("/repo/eslint.config.mjs") },
    });

    const teamConfigs = findTeamConfigs(request);

    expect(teamConfigs).toEqual({
      outcome: "failed",
      error: { kind: "no-file-imports-projection", projection: "disciplines.eslint.mjs" },
    });
  });

  it("refuses naming the slice whose package config does not import it", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");
    const slice = createRepoPath(SLICE);
    assert(slice.outcome === "ok");
    const rootConfig = createRepoPath("eslint.config.mjs");
    assert(rootConfig.outcome === "ok");
    const sliceConfig = createRepoPath("packages/a/eslint.config.mjs");
    assert(sliceConfig.outcome === "ok");
    const request = createTeamConfigsRequest({
      repoRoot: repoRoot.value,
      trackedPaths: [rootConfig.value, sliceConfig.value],
      projections: [projection.value, slice.value],
      fileText: {
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: IMPORTING })
          .mockReturnValueOnce({ outcome: "ok", value: UNRELATED }),
      },
      path: {
        join: vi
          .fn<PathPort["join"]>()
          .mockReturnValueOnce("/repo/eslint.config.mjs")
          .mockReturnValueOnce("/repo/packages/a/eslint.config.mjs"),
      },
    });

    const teamConfigs = findTeamConfigs(request);

    expect(teamConfigs).toEqual({
      outcome: "failed",
      error: {
        kind: "no-file-imports-projection",
        projection: "packages/a/disciplines.eslint.mjs",
      },
    });
  });

  it("gives every script that imports it, in the order git lists them", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");
    const eslintConfig = createRepoPath("eslint.config.mjs");
    assert(eslintConfig.outcome === "ok");
    const lintConfig = createRepoPath("lint.config.js");
    assert(lintConfig.outcome === "ok");
    const request = createTeamConfigsRequest({
      repoRoot: repoRoot.value,
      projections: [projection.value],
      trackedPaths: [eslintConfig.value, lintConfig.value],
      fileText: fileTextHolding({ text: IMPORTING }),
      path: {
        join: vi
          .fn<PathPort["join"]>()
          .mockReturnValueOnce("/repo/eslint.config.mjs")
          .mockReturnValueOnce("/repo/lint.config.js"),
      },
    });

    const teamConfigs = findTeamConfigs(request);

    expect(teamConfigs).toEqual({
      outcome: "ok",
      value: [
        {
          projection: "disciplines.eslint.mjs",
          teamConfigs: [
            { file: "eslint.config.mjs", text: IMPORTING },
            { file: "lint.config.js", text: IMPORTING },
          ],
        },
      ],
    });
  });

  it("refuses when a candidate script cannot be read", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");
    const eslintConfig = createRepoPath("eslint.config.mjs");
    assert(eslintConfig.outcome === "ok");
    const request = createTeamConfigsRequest({
      repoRoot: repoRoot.value,
      projections: [projection.value],
      trackedPaths: [eslintConfig.value],
      fileText: {
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "unreadable", path: "/repo/eslint.config.mjs", detail: "ENOENT" },
        }),
      },
      path: { join: vi.fn<PathPort["join"]>().mockReturnValueOnce("/repo/eslint.config.mjs") },
    });

    const teamConfigs = findTeamConfigs(request);

    expect(teamConfigs).toEqual({
      outcome: "failed",
      error: { kind: "config-candidate-unreadable", file: "eslint.config.mjs", detail: "ENOENT" },
    });
  });

  it("gives a projection no team config when nothing imports it and no ESLint config sits in its folder", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");
    const slice = createRepoPath(SLICE);
    assert(slice.outcome === "ok");
    const sliceConfig = createRepoPath("packages/a/eslint.config.mjs");
    assert(sliceConfig.outcome === "ok");
    const ownConfig = createRepoPath("my-eslint.config.mjs");
    assert(ownConfig.outcome === "ok");
    const request = createTeamConfigsRequest({
      repoRoot: repoRoot.value,
      trackedPaths: [sliceConfig.value, ownConfig.value],
      projections: [projection.value, slice.value],
      fileText: {
        read: vi
          .fn<FileTextPort["read"]>()
          .mockReturnValueOnce({ outcome: "ok", value: IMPORTING })
          .mockReturnValueOnce({ outcome: "ok", value: UNRELATED }),
      },
    });

    const found = findTeamConfigs(request);

    expect(found).toEqual({
      outcome: "ok",
      value: [
        { projection: "disciplines.eslint.mjs", teamConfigs: [] },
        {
          projection: "packages/a/disciplines.eslint.mjs",
          teamConfigs: [{ file: "packages/a/eslint.config.mjs", text: IMPORTING }],
        },
      ],
    });
  });

  it("reads every tracked script but the projection version 1's own project removes", () => {
    const paths = {
      projection: PROJECTION,
      removed: "packages/b/disciplines.eslint.mjs",
      config: "eslint.config.mjs",
    } as const;
    assert(areRepoPaths(paths));
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const join = vi.fn<PathPort["join"]>().mockReturnValue("/repo/eslint.config.mjs");

    const found = findTeamConfigs(
      createTeamConfigsRequest({
        repoRoot: repoRoot.value,
        projections: [paths.projection],
        removed: [paths.removed],
        trackedPaths: [paths.config, paths.removed],
        fileText: fileTextHolding({ text: IMPORTING }),
        path: { join },
      }),
    );

    expect(found).toEqual({
      outcome: "ok",
      value: [
        {
          projection: paths.projection,
          teamConfigs: [{ file: paths.config, text: IMPORTING }],
        },
      ],
    });
    expect(join.mock.calls).toEqual([[{ segments: ["/repo", paths.config] }]]);
  });

  it("reads no script under node_modules", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const projection = createRepoPath(PROJECTION);
    assert(projection.outcome === "ok");
    const vendored = createRepoPath("node_modules/x/index.js");
    assert(vendored.outcome === "ok");
    const request = createTeamConfigsRequest({
      repoRoot: repoRoot.value,
      projections: [projection.value],
      trackedPaths: [vendored.value],
    });

    const teamConfigs = findTeamConfigs(request);

    expect(teamConfigs).toEqual({
      outcome: "ok",
      value: [{ projection: "disciplines.eslint.mjs", teamConfigs: [] }],
    });
    expect(request.fileText.read).not.toHaveBeenCalled();
  });

  it("finds no team config, and reads nothing, when version 1 wrote no projection", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const eslintConfig = createRepoPath("eslint.config.mjs");
    assert(eslintConfig.outcome === "ok");
    const request = createTeamConfigsRequest({
      repoRoot: repoRoot.value,
      projections: [],
      trackedPaths: [eslintConfig.value],
    });

    const teamConfigs = findTeamConfigs(request);

    expect(teamConfigs).toEqual({ outcome: "ok", value: [] });
    expect(request.fileText.read).not.toHaveBeenCalled();
  });
});
